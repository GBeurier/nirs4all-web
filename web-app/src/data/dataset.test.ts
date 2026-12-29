import { expect, it } from 'vitest'
import { materializeArrays, summarize } from './dataset'
import { setTargetTask } from './targets'

it('keeps array row order, named observations, bands and masks with a declared quantitative target', async () => {
  const ds = await materializeArrays({
    nSamples: 4, nFeatures: 2, X: [1, 2, NaN, 4, 5, 6, 7, 8], axis: [1100, 1000], axisUnit: 'nm',
    y: [10, NaN, 30, 40], targetName: 'protein', taskType: 'regression',
    metadata: [{ name: 'site', kind: 'categorical', values: ['001', '002', null, 'A'] }],
    sampleIds: ['β', '001', 'α', '3'], partitions: ['test', 'train', 'train', 'train'],
  })
  expect(ds.metadata?.[0].values).toEqual(['001', '002', null, 'A'])
  expect(ds.axis).toEqual([1100, 1000])
  expect(ds.sampleIds).toEqual(['β', '001', 'α', '3'])
  expect(ds.partitions).toEqual(['test', 'train', 'train', 'train'])
  expect([...ds.X]).toEqual([1, 2, NaN, 4, 5, 6, 7, 8])
  expect([...ds.y]).toEqual([10, NaN, 30, 40])
  expect(summarize(ds)).toMatchObject({ nTrain: 3, nTest: 1, yStats: { max: 40 } })
  expect(setTargetTask(ds, 'multiclass').classes).toEqual(['10', '', '30', '40'])
})

it('keeps projected class codes when the first row is held out', async () => {
  const ds = await materializeArrays({
    nSamples: 3, nFeatures: 1, X: [0, 1, 2], axis: [0], axisUnit: 'index',
    y: [0, 1, 1], classes: ['10', '2', '2'], targetName: 'grade', taskType: 'binary',
    partitions: ['test', 'train', 'train'], sampleIds: ['x', 'y', 'z'],
  })
  expect([...ds.y]).toEqual([0, 1, 1])
  expect(ds.classes).toEqual(['10', '2', '2'])
})
