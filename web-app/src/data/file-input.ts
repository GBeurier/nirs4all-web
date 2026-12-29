import { dataset, type Dataset, type DatasetOptions } from 'nirs4all'
import type { MaterializedDataset } from '@/engine/types'

// Dataset.beside contains JSON members of the run request outside the record.
// Neither these non-enumerable properties nor Dataset methods cross postMessage.
export type Declarations = Pick<DatasetOptions, 'folds' | 'repetition' | 'aggregate'>
export function declarations(source: Dataset): Declarations {
  const { beside } = source as Dataset & { beside: Record<string, string> }
  return Object.fromEntries(['folds', 'repetition', 'aggregate'].flatMap(k =>
    beside[k] === undefined ? [] : [[k, JSON.parse(beside[k])]]))
}

const fields = ['X', 'y', 'partitions', 'sampleIds', 'metadata', 'taskType', 'targetName', 'repetition', 'folds', 'groupIds', 'originIds', 'augmented'] as const
export interface FileInput {
  record: string
  options: Declarations
  ids: string[]
  view: Pick<MaterializedDataset, typeof fields[number]>
}
const originals = new WeakMap<FileInput, Dataset>()

export function rememberInput(ds: MaterializedDataset, source: Dataset, options: Declarations, ids: string[]) {
  // The page replaces arrays on edits. Structured clone preserves references
  // within the message, so this check works on both sides of the worker.
  const view = Object.fromEntries(fields.map(k => [k, ds[k]])) as FileInput['view']
  ds.fileInput = { record: source.record, options, ids, view }
  originals.set(ds.fileInput, source)
}

export async function fileInput(ds: MaterializedDataset) {
  const input = ds.fileInput
  if (!input || fields.some(k => ds[k] !== input.view[k])) return
  const data = originals.get(input) ?? await dataset(input.record, null, input.options)
  return { data, ids: input.ids }
}
