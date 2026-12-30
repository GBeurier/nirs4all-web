import { bands, dataset, dataset_summary, load_data_io_wasm, rows } from 'nirs4all'
import { expect, it } from 'vitest'
import { loadSampleDataset, SAMPLES } from './samples'
import { fileView, ioRetainedOf, mapAssembledToMaterialized, type AssembledFull } from './wasm-io'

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

it('keeps the ascending Meat wavenumbers in the IO record and the reopened Web view', async () => {
  const ds = await loadSampleDataset('meat')
  const retained = ioRetainedOf(ds)!
  const features = retained.spec.sources!.filter(source => source.role === 'features')
  expect(features.map(source => source.input).sort()).toEqual(['Xtest.csv', 'Xtrain.csv'])
  expect(features.map(source => source.params?.header_unit)).toEqual(['cm-1', 'cm-1'])
  expect(ds.axisUnit).toBe('cm-1')
  expect(ds.axis).toHaveLength(448)
  expect(ds.axis.slice(0, 2)).toEqual([1005.3495, 1007.279])
  expect(ds.axis.at(-1)).toBe(1867.864)
  expect(ds.axis.every((value, i) => !i || value > ds.axis[i - 1])).toBe(true)

  const record = await dataset(retained.record, null, retained.options)
  expect((await dataset_summary(record)).sources[0].unit).toBe('cm-1')
  expect(await bands(record, 'cm-1')).toEqual(ds.axis)
  expect(await bands(record, 'nm')).not.toEqual(ds.axis)
  const reopened = await fileView(record, {}, retained.analysis.plan)
  expect(reopened.axis).toEqual(ds.axis)
  expect(reopened.axisUnit).toBe('cm-1')
  expect(reopened.partitions).toEqual(ds.partitions)
  expect(reopened.sampleIds).toEqual(ds.sampleIds)
  expect(reopened.repetition).toBe('sample_id')
  expect(reopened.metadata).toEqual(ds.metadata)
})
