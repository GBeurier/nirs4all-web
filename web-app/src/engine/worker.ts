// Engine Web Worker: hosts MainEngine off the main thread so heavy libn4m /
// dag-ml WASM compute (notably the AOM operator screen on a large dataset) never
// blocks the UI. The main thread talks to it through WorkerEngine (worker-engine.ts)
// with a tiny request/response protocol: {countVariants|run|predict|export|explain|explain-batch|importance|compare-profiles|baseline-preview|cancel} in, {progress|
// result|error} out, correlated by job id. onProgress is relayed as messages and
// AbortSignal is bridged to a per-job AbortController.
/// <reference lib="webworker" />
import { countVariants } from './core-recipe'
import { MainEngine } from './main-engine'
import { isRtErrorException, rtErrorToWire } from './rt'
import { runResultToRtResultEnvelope } from './rt-result'
import { buildWebRuntimeProfile } from './web-profile'
import { runOwnerPreview, type OwnerPreviewMessage as PreviewMsg } from './owner-preview'
import type {
  NativeRobustnessEvidencePublicationHandoff,
  RobustnessEvidenceSidecarOptions,
  RunOptions,
} from './types'

const ctx = self as unknown as DedicatedWorkerGlobalScope
// The served module worker and the single-file inline worker run the same owner DAG-ML engine.
const engine = new MainEngine({ mainThread: false, profile: buildWebRuntimeProfile() })
const controllers = new Map<string, AbortController>()

interface RunMsg {
  type: 'run'
  id: string
  ds: Parameters<MainEngine['run']>[0]
  dsl: Parameters<MainEngine['run']>[1]
  allowFallback?: boolean
  robustnessEvidencePublicationHandoff?: NativeRobustnessEvidencePublicationHandoff
  robustnessEvidenceSidecar?: RobustnessEvidenceSidecarOptions
}
interface PredictMsg { type: 'predict'; id: string; model: Parameters<MainEngine['predict']>[0]; Xnew: Float64Array; nSamples: number; nFeatures: number; featureNames?: string[] }
interface ExportMsg { type: 'export'; id: string; model: Parameters<MainEngine['exportModel']>[0]; allowTrainingRows: boolean }
interface ExplainMsg { type: 'explain'; id: string; request: Parameters<MainEngine['explain']>[0] }
interface ExplainBatchMsg { type: 'explain-batch'; id: string; request: Parameters<MainEngine['explainBatch']>[0] }
interface ImportanceMsg { type: 'importance'; id: string; request: Parameters<MainEngine['importance']>[0] }
interface CompareMsg { type: 'compare-profiles'; id: string; request: Parameters<MainEngine['compareProfiles']>[0] }
interface BaselinePreviewMsg { type: 'baseline-preview'; id: string; request: Parameters<MainEngine['baselinePreview']>[0] }
interface CancelMsg { type: 'cancel'; id: string }
interface CountMsg { type: 'countVariants'; id: string; dsl: RunMsg['dsl']; split: unknown[] }
type InMsg = CountMsg | RunMsg | PredictMsg | ExportMsg | ExplainMsg | ExplainBatchMsg | ImportanceMsg | CompareMsg | BaselinePreviewMsg | CancelMsg | PreviewMsg

ctx.onmessage = (ev: MessageEvent<InMsg>) => {
  void handle(ev.data)
}

async function handle(msg: InMsg): Promise<void> {
  if (msg.type === 'cancel') {
    controllers.get(msg.id)?.abort()
    return
  }
  const ctrl = new AbortController()
  controllers.set(msg.id, ctrl)
  const opts: RunOptions = {
    signal: ctrl.signal,
    onProgress: (progress) => ctx.postMessage({ type: 'progress', id: msg.id, progress }),
    allowFallback: msg.type === 'run' ? msg.allowFallback : undefined,
    robustnessEvidencePublicationHandoff: msg.type === 'run' ? msg.robustnessEvidencePublicationHandoff : undefined,
    robustnessEvidenceSidecar: msg.type === 'run' ? msg.robustnessEvidenceSidecar : undefined,
  }
  try {
    if (msg.type === 'countVariants') {
      ctx.postMessage({ type: 'result', id: msg.id, result: await countVariants(msg.dsl, msg.split) })
    } else if (msg.type === 'preview') {
      const result = await runOwnerPreview(msg, ctrl.signal)
      ctx.postMessage({ type: 'preview-result', id: msg.id, datasetKey: msg.datasetKey, result })
    } else if (msg.type === 'run') {
      const result = await engine.run(msg.ds, msg.dsl, opts)
      ctx.postMessage({
        type: 'result',
        id: msg.id,
        result,
        rtResult: runResultToRtResultEnvelope(result, { allowFallback: msg.allowFallback === true }),
      })
    } else if (msg.type === 'explain') {
      // Methods reports evaluation batches. Core reports progress at the job boundary.
      const result = await engine.explain(msg.request, {
        signal: ctrl.signal,
        onProgress: (progress) => ctx.postMessage({ type: 'progress', id: msg.id, progress }),
      })
      ctx.postMessage({ type: 'result', id: msg.id, result })
    } else if (msg.type === 'explain-batch') {
      const result = await engine.explainBatch(msg.request, {
        signal: ctrl.signal,
        onProgress: (progress) => ctx.postMessage({ type: 'progress', id: msg.id, progress }),
      })
      ctx.postMessage({ type: 'result', id: msg.id, result })
    } else if (msg.type === 'importance') {
      ctx.postMessage({ type: 'result', id: msg.id, result: await engine.importance(msg.request) })
    } else if (msg.type === 'compare-profiles') {
      ctx.postMessage({ type: 'result', id: msg.id, result: await engine.compareProfiles(msg.request) })
    } else if (msg.type === 'baseline-preview') {
      ctx.postMessage({ type: 'result', id: msg.id, result: await engine.baselinePreview(msg.request) })
    } else if (msg.type === 'export') {
      const result = await engine.exportModel(msg.model, { allowTrainingRows: msg.allowTrainingRows })
      ctx.postMessage({ type: 'result', id: msg.id, result })
    } else {
      const result = await engine.predict(msg.model, msg.Xnew, msg.nSamples, msg.nFeatures, msg.featureNames)
      ctx.postMessage({ type: 'result', id: msg.id, result })
    }
  } catch (e) {
    const err = e instanceof Error ? e : new Error(String(e))
    // forward name so the client can rebuild an AbortError DOMException (App.tsx
    // suppresses those) rather than surfacing a cancel as a hard error; forward the
    // typed RtError (B-018) so a strict-mode refusal keeps its cause across the boundary.
    ctx.postMessage({ type: 'error', id: msg.id, ...(msg.type === 'preview' && { datasetKey: msg.datasetKey }), name: err.name, message: err.message, rtError: isRtErrorException(e) ? rtErrorToWire(e.rtError) : undefined })
  } finally {
    controllers.delete(msg.id)
  }
}
