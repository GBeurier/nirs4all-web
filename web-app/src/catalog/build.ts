import type { MaterializedDataset, PipelineDSL, TaskType } from '@/engine/types'
import { defaultParams, modelsForTask } from './nodes'

let uid = 0
const sid = () => `step-${(uid++).toString(36)}`

const FOLDS = 5

/** An editable initial canvas, separate from the authoritative Studio preset catalogue.
 *  Its number of components is one that the bands and the smallest training fold of `ds` allow. */
export function defaultPipeline(taskType: TaskType, ds?: MaterializedDataset): PipelineDSL {
  const regression = taskType === 'regression'
  const train = ds ? ds.partitions.filter((p) => p === 'train').length || ds.nSamples : Infinity
  const smallestFit = ds?.folds?.length
    ? Math.min(...ds.folds.map(f => f.trainSampleIds?.length ?? train - f.valSampleIds.length))
    : train - Math.ceil(train / FOLDS) - 1
  const allowed = ds ? Math.max(1, Math.min(ds.nFeatures, smallestFit)) : Infinity
  const modelType = regression ? 'n4m:models.pls.pls_regression' : 'n4m:models.classification.pls_lda'
  const dsl: PipelineDSL = {
    name: 'Untitled pipeline',
    steps: regression ? [] : [
      { id: sid(), type: 'n4m:preprocessing.scatter.snv', params: defaultParams('n4m:preprocessing.scatter.snv') },
      { id: sid(), type: 'n4m:preprocessing.derivatives.savitzky_golay',
        params: { ...defaultParams('n4m:preprocessing.derivatives.savitzky_golay'), window_length: 17, polyorder: 2, deriv: 2 } },
    ],
    model: { id: sid(), type: modelType, params: { ...defaultParams(modelType), n_components: Math.min(regression ? 12 : 8, allowed) } },
    cv: { folds: FOLDS, seed: 42 },
  }
  const models = modelsForTask(taskType)
  if (dsl.model && !models.some((model) => model.type === dsl.model!.type) && models.length) {
    dsl.model = { id: sid(), type: models[0].type, params: defaultParams(models[0].type) }
  }
  return dsl
}
