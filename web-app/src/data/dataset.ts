import { bands, dataset, dataset_summary, metadata, rows, x, y } from 'nirs4all'
import type { MaterializedDataset, Partition, TaskType } from '@/engine/types'

export type ArrayDataset = Omit<MaterializedDataset, 'X' | 'y'> & { X: number[]; y: number[] }

/** The array host supplies an already projected y, including any class numbers.
 * Read it as raw values so Core never numbers those classes a second time. */
export async function materializeArrays(input: ArrayDataset): Promise<MaterializedDataset> {
  const data = await dataset({ data: input.X, rows: input.nSamples, cols: input.nFeatures }, input.y, {
    metadata: input.metadata && Object.fromEntries(input.metadata.map(({ name, values }) => [name, values])),
    sample_ids: input.sampleIds, partition: input.partitions, target_names: [input.targetName],
    task_type: input.taskType === 'regression' ? 'regression' : 'classification',
    ...(input.axisUnit === 'nm' || input.axisUnit === 'cm-1'
      ? { wavelengths: input.axis, unit: input.axisUnit } : { feature_names: input.featureNames ?? input.axis.map(String) }),
  })
  const info = await dataset_summary(data)
  const ids = await rows(data)
  const columns = input.metadata && await metadata(data)
  return {
    ...input, nSamples: info.num_samples, nFeatures: info.num_features, targetName: info.target_names[0],
    ...(columns && { metadata: input.metadata!.map(column => ({ ...column, values: columns[column.name] as typeof column.values })) }),
    sampleIds: ids.sample.map(String), partitions: ids.partition as Partition[], axis: input.axisUnit === 'nm' || input.axisUnit === 'cm-1' ? await bands(data) : input.axis,
    X: Float64Array.from((await x(data)).flat(), v => v ?? NaN),
    y: Float64Array.from(await y(data, { y: 'raw' }), ([v]) => v === null ? NaN : Number(v)),
  }
}

export interface DatasetSummary {
  name: string
  nSamples: number
  nFeatures: number
  nTrain: number
  nTest: number
  axisRange: [number, number]
  axisUnit: string
  taskType: TaskType
  targetName: string
  classes?: { label: string; count: number }[]
  yStats?: { min: number; max: number; mean: number; std: number }
}

export function summarize(ds: MaterializedDataset): DatasetSummary {
  const nTrain = ds.partitions.filter((p) => p === 'train').length
  const nTest = ds.partitions.filter((p) => p === 'test').length
  const summary: DatasetSummary = {
    name: ds.targetName,
    nSamples: ds.nSamples,
    nFeatures: ds.nFeatures,
    nTrain,
    nTest,
    axisRange: [ds.axis[0] ?? 0, ds.axis[ds.axis.length - 1] ?? 0],
    axisUnit: ds.axisUnit,
    taskType: ds.taskType,
    targetName: ds.targetName,
  }
  if (ds.taskType === 'regression') {
    const vals = Array.from(ds.y).filter(Number.isFinite)
    // a target-less dataset (explore / predict-only) has no finite y — leave
    // yStats undefined rather than emitting Math.min([]) = +Infinity in the UI.
    if (vals.length > 0) {
      const mean = vals.reduce((a, b) => a + b, 0) / vals.length
      const std = Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, vals.length - 1))
      summary.yStats = { min: Math.min(...vals), max: Math.max(...vals), mean, std }
    }
  } else if (ds.classes) {
    const counts = new Map<string, number>()
    for (const c of ds.classes) if (c !== '') counts.set(c, (counts.get(c) ?? 0) + 1)
    summary.classes = [...counts.entries()].map(([label, count]) => ({ label, count })).sort((a, b) => a.label.localeCompare(b.label))
  }
  return summary
}
