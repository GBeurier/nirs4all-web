import { isFitRefusal, markFitRefusal } from './fit-refusal'
import {
  exportN4me,
  isNativeModelState,
  fitModel as fitNativeModel,
  predictModel as predictNativeModel,
  predictNamedPipeline,
} from './methods/n4m'
import { libn4mPreprocessor } from './methods/preproc'
import { load_methods_wasm } from 'nirs4all'
import type { ModelBackend } from './orchestrate'
import { nodeByType } from '@/catalog/nodes'
import { makeRtError, RtErrorException } from './rt'

/**
 * The real nirs4all-methods engine (libn4m, C++ → WASM). Lazily imported so the
 * n4m.wasm only loads when actually used (served build).
 *
 */
export async function loadLibn4mBackend(): Promise<ModelBackend> {
  const n4m = await load_methods_wasm()
  const backend: ModelBackend = {
    id: 'libn4m-wasm',
    fit: (spec, X, Y, nComp) => {
      const def = nodeByType(spec.type)
      if (!def?.native) throw new Error(`Unknown Methods model ${spec.type}.`)
      const params = def.params.some(p => p.name === 'n_components') ? { ...spec.params, n_components: nComp } : spec.params
      return fitNativeModel(spec.type, params, X, Y)
    },
    predict: (model, X) => {
      if (!isNativeModelState(model)) throw new Error('This model comes from an earlier version of the application.')
      return predictNativeModel(model, X)
    },
    share: (model, allowTrainingRows) =>
      isNativeModelState(model) ? { ...model, n4me: exportN4me(model.n4me, allowTrainingRows) } : model,
    // A chain of N4ME transformers / selectors ending in an N4ME model is one
    // native RolePipeline: libn4m then checks the input column names (F03).
    // Train-only row operators (state null) are not replayed; a feature union or
    // a legacy coefficient model is not one pipeline.
    predictNamed: (st, modelType, X, featureNames, inputNames) => {
      const model = st.model
      if ((st.branch && st.branch.length >= 2) || !isNativeModelState(model) || !model.fitParams) return undefined
      const replayed = st.chain.filter((s) => s.state !== null)
      if (!replayed.every((s) => s.state instanceof Uint8Array)) return undefined
      const steps = replayed.map((s) => ({ type: s.type, params: s.params, n4me: s.state as Uint8Array }))
      return predictNamedPipeline(steps, { type: modelType, state: { ...model, fitParams: model.fitParams } }, X, featureNames, inputNames)
    },
    preproc: libn4mPreprocessor, // preprocessing numerics in libn4m too
  }
  return {
    ...backend,
    fit: (spec, X, Y, nComp) => {
      try {
        return backend.fit(spec, X, Y, nComp)
      } catch (error) {
        if (!(error instanceof n4m.N4mError)) throw error
        const numerical = error.status === n4m.Status.ERR_NUMERICAL_FAILURE || /convergence failed/i.test(error.message)
        const diagnostic = new RtErrorException(makeRtError({
          verb: 'run',
          cause: error.status === n4m.Status.ERR_INVALID_ARGUMENT ? 'invalid_request' : 'runtime_error',
          message: `${nodeByType(spec.type)?.name ?? spec.type} could not fit ${X.rows} samples × ${X.cols} features${'n_components' in spec.params ? ` with ${nComp} components` : ''}: ${error.message}.`,
          mitigation: numerical
            ? 'Try fewer components and check for constant or redundant features and targets.'
            : 'Check this model’s parameters and the dataset dimensions.',
          detail: error.stack,
        }))
        throw isFitRefusal(error) ? markFitRefusal(diagnostic) : diagnostic
      }
    },
  }
}
