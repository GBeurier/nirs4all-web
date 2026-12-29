import { describeColumns } from '@/engine/feature-identity'
import type { FittedPipeline } from '@/engine/types'

export { readPredictionFile, readReferenceFile, type PredictionInput } from './wasm-io'

/** How the input's columns meet the model's: checked by name and order, or
 *  taken by position (and why). */
export function columnContract(model: Pick<FittedPipeline, 'features' | 'nFeatures'>, featureNames: string[] | undefined): { checked: boolean; message: string } {
  if (!model.features) {
    return {
      checked: false,
      message: `This model records no column names (index axis or older bundle): the ${model.nFeatures} columns are taken by position and their order is not checked.`,
    }
  }
  const columns = describeColumns(model.features)
  if (!featureNames) {
    return {
      checked: false,
      message: `This file has no header row: its ${model.nFeatures} columns are taken by position as the model's ${columns}. Their order is not checked; include the header row to have it checked.`,
    }
  }
  return { checked: true, message: `Columns checked by name and order against the model's ${columns}.` }
}
