import { export as exportCore, load_model, native_json } from 'nirs4all'
import { retainedSteps, usesCoreRun } from './core-recipe'
import { isCoreModel, corePredictor, runCore } from './core-run'
// Served and single-file workers share this dispatch. Only the special
// training profiles use the lower-level DAG-ML and Methods adapters.
import { loadLibn4mBackend } from './backends'
import { loadMlJsBackend } from './mljs-backend'
import { DagMlEngine } from './dagml-engine'
import { dagMlAvailable } from './dagml'
import { assertAomBudget } from './guard'
import { backendIdOf, trainingRowSteps, predictPipelineMatrix, type ModelBackend } from './orchestrate'
import { type PredictionMatrix, runExplain, validateExplainRequest } from './explain'
import { load_methods_wasm } from 'nirs4all'
import { withWasmRobustnessEvidencePublicationTrace } from './robustness-evidence'
import { createRobustnessEvidencePublisherFromSidecar } from './robustness-evidence-sidecar'
import { isRtErrorException, makeRtError, RtErrorException } from './rt'
import { compareImportanceProfiles, computeImportance, describePipeline, previewBaseline, rawAffineCoefficients } from './importance'
import type {
  BaselinePreviewRequest,
  BaselinePreviewResponse,
  CompareProfilesRequest,
  CompareProfilesResponse,
  ExplainBatchOptions,
  ExplainBatchRequest,
  ExplainBatchResponse,
  ImportanceRequest,
  ImportanceResponse,
} from './types'
import type { Engine, ExplainOptions, ExplainRequest, ExplainResponse, ExportOptions, FittedPipeline, MaterializedDataset, PipelineDSL, PredictResult, RunOptions, RunResult } from './types'
import { buildWebRuntimeProfile, type WebRuntimePolicy, type WebRuntimeProfile, webRuntimePolicy } from './web-profile'

export interface MainEngineOptions {
  /** true when MainEngine runs on the browser UI thread instead of a Worker. */
  mainThread?: boolean
  /** Product execution profile. Builds inject this explicitly; tests/hosts may override it. */
  profile?: WebRuntimeProfile
}

function earlierVersion(verb: 'predict' | 'export') {
  return new RtErrorException(makeRtError({
    verb, cause: 'unsupported_capability', unsupported_capability: 'earlier_version',
    message: 'This model comes from an earlier version of the application.',
    mitigation: 'Train the pipeline again to use this version.',
  }))
}

export class MainEngine implements Engine {
  readonly name = 'nirs4all-wasm'
  private readonly dagml: DagMlEngine
  private readonly mainThread: boolean
  private readonly policy: WebRuntimePolicy

  constructor(opts: MainEngineOptions = {}) {
    this.mainThread = opts.mainThread ?? (typeof location !== 'undefined' && location.protocol === 'file:')
    this.policy = webRuntimePolicy(opts.profile ?? buildWebRuntimeProfile())
    this.dagml = new DagMlEngine({ profile: this.policy.profile })
  }

  async run(ds: MaterializedDataset, dsl: PipelineDSL, opts: RunOptions = {}): Promise<RunResult> {
    if (this.policy.schedulerFallback === 'forbid' && opts.allowFallback === true) {
      throw new RtErrorException(makeRtError({
        verb: 'run',
        cause: 'invalid_request',
        message: 'The strict Web profile forbids runtime fallback requests.',
        mitigation: 'Remove allowFallback, or use the explicitly transitional development profile.',
      }))
    }
    const dagMlReady = dagMlAvailable()
    const robustnessEvidencePublisher = opts.robustnessEvidencePublisher
      ?? createRobustnessEvidencePublisherFromSidecar(opts.robustnessEvidenceSidecar)
    // Warn (or refuse) an oversized operator-adaptive screen before any compute,
    // so a heavy AOM/POP run is never silent (it runs in a worker, cancellable).
    assertAomBudget(ds, dsl, opts.onProgress, { mainThread: this.mainThread })
    if (dagMlReady) {
      const result = usesCoreRun(ds, dsl)
        ? await runCore(ds, dsl, opts)
        : await this.dagml.run(ds, dsl, opts)
      if (ds.ioWarnings?.length) result.warnings = [...ds.ioWarnings, ...(result.warnings ?? [])]
      return withWasmRobustnessEvidencePublicationTrace(result, ds, opts.robustnessEvidencePublicationHandoff, robustnessEvidencePublisher)
    }
    throw new RtErrorException(makeRtError({
      verb: 'run',
      cause: 'unavailable_backend',
      message: 'dag-ml WASM is unavailable; refusing to run the browser/WASM path without it.',
      mitigation: 'Serve the app over HTTP(S) or use the single-file build, both of which run the staged dag-ml WASM in a Web Worker.',
    }))
  }

  async predict(model: FittedPipeline, Xnew: Float64Array, nSamples: number, nFeatures: number, featureNames?: string[]): Promise<PredictResult> {
    if (isCoreModel(model)) return corePredictor(model, featureNames)(Xnew, nSamples, nFeatures)
    if (!(model.state as { nativeRefit?: unknown })?.nativeRefit) throw earlierVersion('predict')
    return this.dagml.predict(model, Xnew, nSamples, nFeatures, featureNames)
  }

  async explain(request: ExplainRequest, opts: ExplainOptions = {}): Promise<ExplainResponse> {
    // Validation (task type, shapes, settings) precedes any WASM load or model evaluation.
    validateExplainRequest(request)
    const methods = await load_methods_wasm()
    const { model, featureNames } = request
    const response = await runExplain(request, methods, this.explainPredictor(model, featureNames), {
      ...opts,
      rawAffine: async () => rawAffineCoefficients(model, featureNames),
    })
    if (!response.profile) return response
    // The mean-gradient profile states whether the pipeline it linearizes is affine.
    const preprocessing = describePipeline(model, featureNames)
    return preprocessing ? { ...response, profile: { ...response.profile, preprocessing } } : response
  }

  async explainBatch(request: ExplainBatchRequest, opts: ExplainBatchOptions = {}): Promise<ExplainBatchResponse> {
    const fail = (e: unknown): { ok: false; error: string; capability?: string } => {
      if (e instanceof DOMException && e.name === 'AbortError') throw e
      const capability = isRtErrorException(e) ? e.rtError.unsupported_capability ?? undefined : undefined
      return { ok: false, error: isRtErrorException(e) ? [e.rtError.message, e.rtError.mitigation].filter(Boolean).join(' ') : e instanceof Error ? e.message : String(e), ...(capability ? { capability } : {}) }
    }
    let importance: ExplainBatchResponse['importance'] = null
    if (request.importance) {
      opts.onProgress?.({ item: -1, done: 0, total: 1 })
      try {
        importance = { ok: true, result: await this.importance(request.importance) }
      } catch (e) {
        importance = fail(e)
      }
      opts.onProgress?.({ item: -1, done: 1, total: 1 })
    }
    const explanations: ExplainBatchResponse['explanations'] = []
    for (const [item, req] of request.explanations.entries()) {
      if (opts.signal?.aborted) throw new DOMException('Operation canceled.', 'AbortError')
      try {
        const result = await this.explain(req, { signal: opts.signal, onProgress: (p) => opts.onProgress?.({ ...p, item }) })
        explanations.push({ ok: true, result })
      } catch (e) {
        explanations.push(fail(e))
      }
    }
    return { importance, explanations }
  }

  async importance(request: ImportanceRequest): Promise<ImportanceResponse> {
    return computeImportance(request, await load_methods_wasm())
  }

  async compareProfiles(request: CompareProfilesRequest): Promise<CompareProfilesResponse> {
    return compareImportanceProfiles(request, await load_methods_wasm())
  }

  async baselinePreview(request: BaselinePreviewRequest): Promise<BaselinePreviewResponse> {
    return previewBaseline(request, await load_methods_wasm())
  }

  /**
   * Batch predictor for one explanation. A native browser REFIT model is validated once:
   * the first batch goes through the complete dag-ml replay (package + learned-state binding
   * checks, identity-aligned PREDICT), and the replay's own host-sidecar function
   * (`predictPipelineMatrix` on the same fitted state) must reproduce it bit for bit. The
   * remaining perturbed batches — synthetic rows with no sample identity — then call that
   * validated function directly instead of re-hashing the model and every batch per call.
   * Every other model kind keeps its own predict dispatch.
   */
  private explainPredictor(model: FittedPipeline, featureNames?: string[]): (X: Float64Array, nRows: number, nFeatures: number) => Promise<PredictionMatrix> {
    if (isCoreModel(model)) {
      const evaluate = corePredictor(model, featureNames)
      return async (X, rows, cols) => {
        const result = await evaluate(X, rows, cols)
        return { data: result.values, rows, cols: result.cols! }
      }
    }
    if (!(model.state as { nativeRefit?: unknown })?.nativeRefit) throw earlierVersion('predict')
    let validated: ModelBackend | null = null
    return async (X, n, p) => {
      if (validated) return predictPipelineMatrix(model, X, n, p, validated, featureNames)
      const replayed = await this.dagml.predictMatrix(model, X, n, p, featureNames)
      const backend = backendIdOf(model) === 'mljs-classic' ? await loadMlJsBackend() : await loadLibn4mBackend()
      const direct = predictPipelineMatrix(model, X, n, p, backend, featureNames)
      if (direct.rows !== replayed.rows || direct.cols !== replayed.cols || direct.data.some((v, i) => !Object.is(v, replayed.data[i]))) {
        throw new Error('The validated dag-ml replay and the fitted browser pipeline disagree; the model cannot be explained.')
      }
      validated = backend
      return replayed
    }
  }

  async exportModel(model: FittedPipeline, { allowTrainingRows }: ExportOptions): Promise<FittedPipeline> {
    if (isCoreModel(model)) {
      if (!allowTrainingRows && (trainingRowSteps(model).length || retainedSteps(model.dsl).length)) {
        throw new Error('Exporting this model requires consent to share training rows.')
      }
      const bytes = await exportCore(await load_model(model.state.core))
      return { ...model, state: { ...model.state, core: native_json(await load_model(bytes)) } }
    }
    if (!(model.state as { nativeRefit?: unknown })?.nativeRefit) throw earlierVersion('export')
    return this.dagml.exportModel(model, { allowTrainingRows })
  }
}
