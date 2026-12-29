// Main-thread Engine facade over the engine Web Worker (worker.ts). Implements
// the same Engine contract the app codes against, but every run/predict executes
// in the worker — so a long AOM screen or large CV never freezes the UI, progress
// still streams, and Cancel works. Messages are correlated by a per-call job id;
// a rejected job whose error was an AbortError is rebuilt as a DOMException so the
// app's existing cancel handling (App.tsx) behaves identically to the in-thread engine.
import { type RtError, RtErrorException } from './rt'
import type { RtResultWire } from './rt-result'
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
  Engine,
  ExplainOptions,
  ExplainProgress,
  ExplainRequest,
  ExplainResponse,
  ExportOptions,
  FittedPipeline,
  MaterializedDataset,
  PipelineDSL,
  PredictResult,
  RunOptions,
  RunResult,
} from './types'

type RunProgressPayload = Parameters<NonNullable<RunOptions['onProgress']>>[0]
type OutMsg =
  | { type: 'progress'; id: string; progress: RunProgressPayload | ExplainProgress }
  | { type: 'result'; id: string; result: unknown; rtResult?: RtResultWire }
  | { type: 'error'; id: string; name: string; message: string; rtError?: RtError }

const attachRtResult = <T>(result: unknown, rtResult?: RtResultWire): T => {
  if (!rtResult || typeof result !== 'object' || result === null || Array.isArray(result)) return result as T
  return { ...(result as Record<string, unknown>), rtResult } as T
}

export class WorkerEngine implements Engine {
  readonly name = 'nirs4all-wasm-worker'
  private worker: Worker | null = null
  private seq = 0
  private readonly createWorker: () => Worker

  constructor(createWorker: () => Worker) {
    this.createWorker = createWorker
  }

  private ensure(): Worker {
    if (!this.worker) {
      this.worker = this.createWorker()
    }
    return this.worker
  }

  private dispose(worker: Worker): void {
    if (this.worker === worker) this.worker = null
    worker.terminate()
  }

  /** `onProgress` receives the progress payload of the job's own verb (run or explain). */
  private call<T>(payload: Record<string, unknown>, opts?: { signal?: AbortSignal; onProgress?: (p: never) => void }): Promise<T> {
    const worker = this.ensure()
    const id = `job-${++this.seq}`
    return new Promise<T>((resolve, reject) => {
      let done = false
      const finish = (fn: () => void) => {
        if (done) return
        done = true
        cleanup()
        fn()
      }
      const onMessage = (ev: MessageEvent<OutMsg>) => {
        const m = ev.data
        if (!m || m.id !== id) return
        if (m.type === 'progress') {
          opts?.onProgress?.(m.progress as never)
          return
        }
        finish(() => {
          this.dispose(worker)
          if (m.type === 'result') resolve(attachRtResult<T>(m.result, m.rtResult))
          // Preserve the typed RtError across the worker boundary (B-018): a strict
          // (allowFallback omitted/false) refusal in the worker is rebuilt as an
          // RtErrorException so the main thread keeps the typed error path.
          else if (m.rtError) reject(new RtErrorException(m.rtError))
          else reject(m.name === 'AbortError' ? new DOMException(m.message, 'AbortError') : new Error(m.message))
        })
      }
      const onWorkerError = (ev: ErrorEvent) => {
        finish(() => {
          this.dispose(worker)
          reject(new Error(ev.message || 'Engine worker failed to load or crashed.'))
        })
      }
      const onMessageError = () => {
        finish(() => {
          this.dispose(worker)
          reject(new Error('Engine worker sent an unreadable message.'))
        })
      }
      const onAbort = () => {
        finish(() => {
          this.dispose(worker)
          reject(new DOMException('Operation canceled.', 'AbortError'))
        })
      }
      const cleanup = () => {
        worker.removeEventListener('message', onMessage)
        worker.removeEventListener('error', onWorkerError)
        worker.removeEventListener('messageerror', onMessageError)
        opts?.signal?.removeEventListener('abort', onAbort)
      }
      worker.addEventListener('message', onMessage)
      worker.addEventListener('error', onWorkerError)
      worker.addEventListener('messageerror', onMessageError)
      if (opts?.signal) {
        if (opts.signal.aborted) {
          onAbort()
          return
        }
        opts.signal.addEventListener('abort', onAbort)
      }
      worker.postMessage({ ...payload, id })
    })
  }

  countVariants(dsl: PipelineDSL, split: unknown[], signal: AbortSignal): Promise<number> {
    return this.call<number>({ type: 'countVariants', dsl, split }, { signal })
  }

  run(ds: MaterializedDataset, dsl: PipelineDSL, opts: RunOptions = {}): Promise<RunResult> {
    // Plain serializable flags/options are forwarded into the worker payload
    // (onProgress/signal stay main-thread, and function publishers cannot cross
    // postMessage). The worker always emits a neutral RtResult envelope beside
    // the UI RunResult, and the facade attaches it for export/parity consumers.
    return this.call<RunResult>({
      type: 'run',
      ds,
      dsl,
      allowFallback: opts.allowFallback,
      robustnessEvidencePublicationHandoff: opts.robustnessEvidencePublicationHandoff,
      robustnessEvidenceSidecar: opts.robustnessEvidenceSidecar,
    }, opts)
  }

  predict(model: FittedPipeline, Xnew: Float64Array, nSamples: number, nFeatures: number, featureNames?: string[]): Promise<PredictResult> {
    return this.call<PredictResult>({ type: 'predict', model, Xnew, nSamples, nFeatures, featureNames })
  }

  exportModel(model: FittedPipeline, opts: ExportOptions): Promise<FittedPipeline> {
    return this.call<FittedPipeline>({ type: 'export', model, allowTrainingRows: opts.allowTrainingRows })
  }

  /** Runs in the worker; Cancel terminates the worker like a cancelled run. */
  explain(request: ExplainRequest, opts: ExplainOptions = {}): Promise<ExplainResponse> {
    return this.call<ExplainResponse>({ type: 'explain', request }, opts)
  }

  /** One worker job for every selected method; Cancel terminates it like a run. */
  explainBatch(request: ExplainBatchRequest, opts: ExplainBatchOptions = {}): Promise<ExplainBatchResponse> {
    return this.call<ExplainBatchResponse>({ type: 'explain-batch', request }, opts)
  }

  importance(request: ImportanceRequest): Promise<ImportanceResponse> {
    return this.call<ImportanceResponse>({ type: 'importance', request })
  }

  compareProfiles(request: CompareProfilesRequest): Promise<CompareProfilesResponse> {
    return this.call<CompareProfilesResponse>({ type: 'compare-profiles', request })
  }

  baselinePreview(request: BaselinePreviewRequest): Promise<BaselinePreviewResponse> {
    return this.call<BaselinePreviewResponse>({ type: 'baseline-preview', request })
  }
}
