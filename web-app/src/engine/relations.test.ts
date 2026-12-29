import { describe, expect, it, vi } from 'vitest'
import type { MaterializedDataset } from './types'
import { datasetRelations, hasCvGroups } from './relations'
import { buildNativeFolds, nonAugmentedScoreRows, validatePartitionGroups } from './grouped-cv'
import { refitWithDagMl, requireRefitRuntime } from './dagml-refit'
import type { DagMlMod } from './dagml'
import type { ModelBackend } from './orchestrate'

function cohort(): MaterializedDataset {
  return {
    nSamples: 4, nFeatures: 2, X: Float64Array.of(1, 2, 3, 4, 5, 6, 7, 8), axis: [0, 1], axisUnit: 'index',
    y: Float64Array.of(1.2, 2.4, 3.6, 4.8), taskType: 'regression', targetName: 'y', partitions: Array(4).fill('train'),
    sampleIdColumn: 'sample_id', sampleIds: ['α', 'β', 'γ', 'δ'], groupIds: ['001', '001', '002', '002'],
    repetitionIds: ['baseline', 'followup', 'baseline', 'aug'], originIds: [null, null, null, 'γ'], augmented: [false, false, false, true],
  }
}
describe('declared browser relation identities', () => {
  it('keeps textual groups, real repetitions and explicit augmentation origins', () => {
    const ds = cohort()
    expect(ds.sampleIds).toEqual(['α', 'β', 'γ', 'δ'])
    expect(ds.groupIds).toEqual(['001', '001', '002', '002'])
    const records = datasetRelations(ds)
    expect(records[3]).toMatchObject({ observation_id: 's3', sample_id: 'p3', origin_id: 's2', augmented: true, metadata: { original_sample_id: 'δ', original_origin_id: 'γ', original_group_id: '002', identity_basis: 'declared' } })
    expect(records[0].group_id).toBe(records[1].group_id)
    expect(records[0].repetition_id).not.toBe(records[1].repetition_id)
  })
  it('leaves undeclared repetitions absent', () => {
    const ds = cohort(); delete ds.repetitionIds
    expect(datasetRelations(ds).every((r) => r.repetition_id === null)).toBe(true)
  })
  describe('repeated sample ids', () => {
    const replicates = () => {
      const ds = cohort()
      delete ds.groupIds; delete ds.originIds; delete ds.augmented; delete ds.repetitionIds
      ds.sampleIds = ['S1', 'S1', 'S2', 'S2']
      return ds
    }
    // These scans of one physical sample carry different targets (1.2 vs 2.4): dag-ml-data
    // holds one target per physical sample, so the original data is refused (R2), never
    // relabelled or split into independent rows.
    it('refuse one physical sample whose scans carry different targets', () => {
      const ds = replicates()
      expect(ds.repetition).toBeUndefined()
      expect(hasCvGroups(ds)).toBe(false)
      expect(() => datasetRelations(ds)).toThrow(/different targets on its scans/)
    })
    it('refuse before any native split is requested', () => {
      const native = vi.fn(() => JSON.stringify({ id: 'outer', sample_ids: [], folds: [], sample_groups: {} }))
      const kfold = vi.fn(() => JSON.stringify({ id: 'outer', sample_ids: [], folds: [], sample_groups: {} }))
      expect(() => buildNativeFolds({ group_kfold_split_json: native, kfold_split_json: kfold } as unknown as DagMlMod, replicates(), { folds: 2, seed: 42 }, [0, 1, 2, 3])).toThrow(/different targets on its scans/)
      expect(native).not.toHaveBeenCalled()
      expect(kfold).not.toHaveBeenCalled()
    })
    it('refuse a physical sample shared by Train and the held-out Test partition (no partition-prefix detachment)', () => {
      const ds = replicates()
      ds.partitions = ['train', 'test', 'train', 'test']
      expect(() => datasetRelations(ds)).toThrow(/held-out Test partition/)
      expect(() => validatePartitionGroups(ds)).toThrow(/held-out Test partition/)
    })
    it('never group positional identities, which are row handles and not physical samples', () => {
      const ds = replicates()
      ds.sampleIds = ['x', 'x', 'x', 'x']
      ds.identity = { basis: 'positional' }
      expect(hasCvGroups(ds)).toBe(false)
    })
  })
  it.each(['missing-origin', 'unmarked', 'cross-group', 'misaligned', 'ambiguous-origin'])('refuses malformed relation %s before native/model calls', (kind) => {
    const ds = cohort()
    if (kind === 'missing-origin') ds.originIds![3] = 'unknown'
    if (kind === 'unmarked') ds.augmented![3] = false
    if (kind === 'cross-group') ds.groupIds![3] = '001'
    if (kind === 'misaligned') ds.groupIds!.pop()
    if (kind === 'ambiguous-origin') ds.sampleIds[1] = ds.sampleIds[2]
    expect(() => datasetRelations(ds)).toThrow()
  })
  it('refuses a group leaking across an explicit held-out partition', () => {
    const ds = cohort(); ds.partitions[1] = 'test'
    expect(() => validatePartitionGroups(ds)).toThrow(/crosses Train\/Test/)
  })
  it.each(['train', 'test'] as const)('requires a declared group on every %s observation before splitting or fitting', async (partition) => {
    const ds = cohort()
    ds.partitions[0] = partition
    ds.groupIds![0] = null
    const split = vi.fn()
    const fit = vi.fn()
    expect(() => buildNativeFolds({ group_kfold_split_json: split } as unknown as DagMlMod,
      ds, { folds: 2, seed: 42 }, [1, 2, 3])).toThrow(/group_id must be nonempty/)
    await expect(refitWithDagMl(ds, { name: 'missing-group', steps: [], model: { id: 'm', type: 'pls', params: {} } },
      { id: 'unreachable', fit } as unknown as ModelBackend,
      partition === 'test' ? [1, 2, 3] : [0, 1, 2, 3], partition === 'test' ? [0] : [1]))
      .rejects.toThrow(/group_id must be nonempty/)
    expect(split).not.toHaveBeenCalled()
    expect(fit).not.toHaveBeenCalled()
  })
  it('does not require a training group for a prediction-only observation', () => {
    const ds = cohort()
    ds.partitions[0] = 'predict'
    ds.groupIds![0] = null
    expect(() => validatePartitionGroups(ds)).not.toThrow()
  })
  it('excludes augmentations from scoring without changing the selected training rows', () => {
    const ds = cohort()
    const selected = [3, 2, 0, 1]
    expect(nonAugmentedScoreRows(ds, selected)).toEqual([2, 0, 1])
    expect(selected).toEqual([3, 2, 0, 1])
    expect(() => nonAugmentedScoreRows(ds, [3])).toThrow(/non-augmented/)
  })
  it.each(['child-in-test', 'origin-in-test', 'ancestor-in-predict'])('refuses origin leakage without group IDs: %s', (kind) => {
    const ds = cohort()
    delete ds.groupIds
    if (kind === 'child-in-test') ds.partitions[3] = 'test'
    if (kind === 'origin-in-test') ds.partitions[2] = 'test'
    if (kind === 'ancestor-in-predict') {
      ds.partitions[2] = 'predict'
      ds.partitions[1] = 'test'
      ds.originIds![1] = ds.sampleIds[2]
      ds.augmented![1] = true
    }
    expect(() => validatePartitionGroups(ds)).toThrow(/augmentation origin crosses Train\/Test/)
  })
  it('keeps an origin family together without requiring unrelated rows to share its partition', () => {
    const ds = cohort()
    delete ds.groupIds
    ds.partitions[0] = 'test'
    expect(() => validatePartitionGroups(ds)).not.toThrow()
  })
  it('refuses the no-CV origin holdout before REFIT can fit a browser model', async () => {
    const ds = cohort()
    delete ds.groupIds
    ds.partitions[2] = 'test'
    const fit = vi.fn()
    const backend = { id: 'unreachable', fit } as unknown as ModelBackend
    await expect(refitWithDagMl(ds, { name: 'origin-leak', steps: [], model: { id: 'm', type: 'pls', params: {} } },
      backend, [0, 1, 3], [2])).rejects.toThrow(/augmentation origin crosses Train\/Test/)
    expect(fit).not.toHaveBeenCalled()
  })
  it('routes grouped CV to the native API with complete groups and requested folds', () => {
    const native = vi.fn(() => JSON.stringify({ id: 'outer', sample_ids: [], folds: [], sample_groups: {} }))
    const ds = cohort()
    buildNativeFolds({ group_kfold_split_json: native } as unknown as DagMlMod, ds, { folds: 3, seed: 42 }, [0, 1, 2, 3])
    expect(native).toHaveBeenCalledWith('{"n_splits":3}', JSON.stringify(['p0', 'p1', 'p2', 'p3']), JSON.stringify({ p0: 'g0', p1: 'g0', p2: 'g1', p3: 'g1' }), 'outer', undefined)
  })
  it('passes a target-missing scan with a blank declared key as a candidate without inventing a group', () => {
    const ds: MaterializedDataset = {
      ...cohort(), nSamples: 5, X: Float64Array.of(1, 2, 3, 4, 5, 6, 7, 8, 9, 10), y: Float64Array.of(1.2, 1.2, 2.4, 3.6, NaN),
      partitions: Array(5).fill('train'), sampleIds: ['r1', 'r2', 'r3', 'r4', 'r5'],
      groupIds: undefined, repetitionIds: undefined, originIds: undefined, augmented: undefined,
      metadata: [{ name: 'subject', kind: 'numeric', values: [1, 1, 2, 3, null] }],
    }
    ds.repetition = 'subject'
    const native = vi.fn(() => JSON.stringify({ id: 'outer', sample_ids: [], folds: [], sample_groups: {} }))
    buildNativeFolds({ group_kfold_split_json: native } as unknown as DagMlMod, ds, { folds: 3, seed: 42 }, [0, 1, 2, 3])
    expect(native).toHaveBeenCalledWith('{"n_splits":3}', JSON.stringify(['p0', 'p1', 'p2', 'p3']), JSON.stringify({ p0: 'g0', p1: 'g1', p2: 'g2' }), 'outer', JSON.stringify(['p3']))
  })
  it('does not fallback to row KFold when groups or the native export are missing', () => {
    const rowSplit = vi.fn()
    const ds = cohort()
    expect(() => buildNativeFolds({ kfold_split_json: rowSplit } as unknown as DagMlMod, ds, { folds: 2, seed: 0 }, [0, 1, 2, 3])).toThrow(/GroupKFold/)
    expect(rowSplit).not.toHaveBeenCalled()
    delete ds.groupIds
    expect(() => buildNativeFolds({} as DagMlMod, ds, { folds: 2, seed: 0, strategy: 'sample' }, [0, 1, 2, 3])).toThrow(/origin-safe groups/)
  })
  it('requires actual native REFIT/replay exports rather than a compilation badge', () => {
    expect(() => requireRefitRuntime({ compile_pipeline_dsl_artifact_json: vi.fn() } as unknown as DagMlMod)).toThrow(/No direct-fit fallback/)
  })
})
