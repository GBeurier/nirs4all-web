import { dataset, rows } from 'nirs4all'
import { expect, it } from 'vitest'
import { loadSampleDataset, SAMPLES } from './samples'
import { ioRetainedOf, mapAssembledToMaterialized, type AssembledFull } from './wasm-io'
import { load_data_io_wasm } from '@/engine/nirs4all-core'

it.each(SAMPLES)('keeps $id in the order IO supplied and displays its target', async ({ id, task }) => {
  const ds = await loadSampleDataset(id)
  const retained = ioRetainedOf(ds)!
  expect(ds.partitionNames).toEqual((await rows(await dataset(retained.record))).partition.slice().sort())
  expect(ds.targets![0].name).toBe(ds.targetName)
  expect(ds.taskType === 'regression').toBe(task === 'regression')
  expect(ds.identity?.basis).toBe('positional')
  if (id === 'corn') {
    // A genuine second X source in the SAME partition still needs source
    // selection. Assemble the original corn bytes through IO, not a fake DTO.
    const { io: nativeIo } = await load_data_io_wasm()
    const source = retained.spec.sources!.find((s) => s.role === 'features' && s.partition === 'train')!
    const original = retained.inputs.find((f) => f.name === source.input)!
    const second = { name: 'Xtrain_second.csv', bytes: original.bytes }
    const multi: AssembledFull = nativeIo.assembleDataset([...retained.inputs, second], [], JSON.stringify({
      ...retained.spec, sources: [...retained.spec.sources!, { ...source, id: 'train_x_second', input: second.name }],
    }))
    expect(multi.blocks.train.x).toHaveLength(2)
    expect(multi.blocks.test.x).toHaveLength(1)
    expect(() => mapAssembledToMaterialized(multi)).toThrow(/2 feature sources in partition "train"/)
  }
})
