import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import type { PlaygroundResult, PlaygroundRunRequest } from 'nirs4all-ui/playground'
import { initSync as initDagMl } from './wasm/dagml/dag_ml_wasm.js'
import { runOwnerPreview, type OwnerPreviewMessage } from './owner-preview'
import { load_methods_wasm } from 'nirs4all'
import { MainEngine } from './main-engine'
import { hasTarget, missingTargetCount, trainRowsOf } from './partition'
import { PREVIEW_OPS } from '@/components/dataset/preview'
import type { Matrix, NativeEstimator, Transformer } from './wasm/methods/index.js'
import type { MaterializedDataset, PipelineDSL } from './types'

type Cv = NonNullable<PipelineDSL['cv']>

beforeAll(() => {
  initDagMl({ module: readFileSync(new URL('./wasm/dagml/dag_ml_wasm_bg.wasm', import.meta.url)) })
})

function dataset(): MaterializedDataset {
  const nSamples = 14
  const nFeatures = 4
  return {
    X: Float64Array.from(Array.from({ length: nSamples }, (_, row) => [row + 1, row * row + 2, row % 3 + 4, row * 3 + 7]).flat()),
    y: Float64Array.from({ length: nSamples }, (_, row) => 1.25 + row / 2),
    nSamples, nFeatures, axis: [1000, 1100, 1200, 1300], axisUnit: 'nm',
    targetName: 'Concentration', taskType: 'regression',
    sampleIds: Array.from({ length: nSamples }, (_, row) => `sample-${row}`),
    partitions: Array.from({ length: nSamples }, (_, row) => row < 12 ? 'train' : row === 12 ? 'test' : 'predict'),
  }
}

function request(ds: MaterializedDataset, settings: {
  operator?: string
  projection?: boolean
  cv?: Cv
} = {}): OwnerPreviewMessage {
  const needs: PlaygroundRunRequest['needs'] = {
    projection: settings.projection ? 'pca' : null, components: 4,
    loadings: false, outliers: false, folds: Boolean(settings.cv), repetitions: null,
  }
  const steps: PlaygroundRunRequest['steps'] = settings.operator
    ? [{ id: 'preview-step', operatorId: settings.operator, params: {}, enabled: true }]
    : []
  return { type: 'preview', id: 'preview-1', datasetKey: 'dataset-1', ds,
    request: { id: 'preview-1', datasetId: 'dataset-1', steps, cursorStepId: steps[0]?.id ?? null, needs },
    options: { profile: 'dataset-view', fitScope: 'train', folds: settings.cv } }
}

const runPreview = (msg: OwnerPreviewMessage) => runOwnerPreview(msg, new AbortController().signal)
const asMatrix = (ds: MaterializedDataset): Matrix => ({ data: ds.X, rows: ds.nSamples, cols: ds.nFeatures })
function outputRows(result: PlaygroundResult): number[][] {
  const input = result.spectra
  if ('data' in input) return Array.from({ length: input.rows }, (_, row) => Array.from(input.data.subarray(row * input.cols, (row + 1) * input.cols)))
  return input.map((row) => Array.from(row))
}

async function directMsc(ds: MaterializedDataset, rows: readonly number[]): Promise<number[][]> {
  const methods = await load_methods_wasm()
  const operator = new (methods.methodClass('preprocessing.scatter.msc'))() as NativeEstimator & Transformer
  const fit = Float64Array.from(rows.flatMap((row) => Array.from(ds.X.subarray(row * ds.nFeatures, (row + 1) * ds.nFeatures))))
  try {
    operator.fit({ data: fit, rows: rows.length, cols: ds.nFeatures })
    const output = operator.transform(asMatrix(ds))
    return Array.from({ length: output.rows }, (_, row) => Array.from(output.data.subarray(row * output.cols, (row + 1) * output.cols)))
  } finally { operator.dispose() }
}

function mscDataset(noTrain: boolean): MaterializedDataset {
  const rows = [[1, 2, 4, 8], [2, 5, 7, 12], [50, 2, 10, 90], [4, 1, 100, 12], [11, 13, 20, 39], [7, 3, 5, 21]]
  return { ...dataset(), nSamples: rows.length, X: Float64Array.from(rows.flat()),
    y: Float64Array.from([0, 1, 0, NaN, 1, 0]), taskType: 'binary', classes: ['A', 'B', '', 'A', 'B', 'A'],
    sampleIds: rows.map((_, row) => `msc-${row}`),
    partitions: noTrain ? ['test', 'test', 'test', 'test', 'predict', 'predict'] : ['train', 'train', 'train', 'train', 'test', 'predict'],
  }
}

describe('DatasetView native owner preview contracts (conditions 2–5)', () => {
  it.each([false, true])('MSC uses the run training cohort, including missing labels and no-train fallback=%s', async (noTrain) => {
    const ds = mscDataset(noTrain)
    expect(hasTarget(ds, 2)).toBe(false) // finite encoded y with an explicitly missing class label
    expect(hasTarget(ds, 3)).toBe(false)
    expect(trainRowsOf(ds)).toEqual([0, 1])
    expect(missingTargetCount(ds)).toBe(2)
    const result = await runPreview(request(ds, { operator: 'n4m:preprocessing.scatter.msc' }))
    const expected = await directMsc(ds, [0, 1])
    expect(outputRows(result)).toEqual(expected)
    const contaminated = await directMsc(ds, [0, 1, 2, 3, 4, 5])
    expect(contaminated.flat().some((value, index) => Math.abs(value - expected.flat()[index]) > 1e-8)).toBe(true)
    expect(result.warnings?.join(' ')).toContain('all labelled non-predict rows when no train partition exists')
    expect(ds.X[0]).toBe(1) // owner fit/transform must not detach or replace live input
  })

  it('refuses preprocessing when the shared training cohort has no usable targets', async () => {
    const ds = mscDataset(false)
    ds.classes = ds.sampleIds.map(() => '')
    await expect(runPreview(request(ds, { operator: 'n4m:preprocessing.scatter.msc' }))).rejects.toThrow(/needs rows of the training cohort with a value for “Concentration” and complete spectra/)
  })

  // These witnesses require the actual RowL2Normalize owner artifact and its
  // manifest. Do not skip or replace the missing role with column Normalize.
  it('routes Normalize (L2) through the generic row role, preserving zero and extreme finite rows', async () => {
    const op = PREVIEW_OPS.find((candidate) => candidate.id === 'norm')!
    expect(op.type).toBe('n4m:preprocessing.scaling.row_l2_normalize')
    const rows = [[3, 4, 0, 0], [1, -2, 2, 0], [-1, -1, -1, -1], [0, 0, 0, 0],
      [1e300, -1e300, 0, 0], [3e-300, 4e-300, 0, 0]]
    const ds = { ...dataset(), nSamples: rows.length, X: Float64Array.from(rows.flat()),
      y: Float64Array.from({ length: rows.length }, (_, row) => row + 1), sampleIds: rows.map((_, row) => `l2-${row}`),
      partitions: rows.map(() => 'train' as const) }
    const original = ds.X.slice()
    const result = await runPreview(request(ds, { operator: op.type }))
    const output = outputRows(result)
    for (const index of [0, 1, 2, 4, 5]) expect(Math.hypot(...output[index])).toBeCloseTo(1, 12)
    expect(output[3]).toEqual([0, 0, 0, 0])
    for (const index of [0, 5]) {
      expect(output[index][0]).toBeCloseTo(0.6, 12)
      expect(output[index][1]).toBeCloseTo(0.8, 12)
    }
    expect(output[4][0]).toBeCloseTo(Math.SQRT1_2, 12)
    expect(output[4][1]).toBeCloseTo(-Math.SQRT1_2, 12)
    expect(ds.X).toEqual(original)
  })

  it.each([Infinity, -Infinity])('refuses infinite row L2 preview input (%s) without a raw fallback', async (value) => {
    const ds = dataset()
    // A held-out transform row must be checked even though fit only sees train.
    ds.X[12 * ds.nFeatures] = value
    await expect(runPreview(request(ds, { operator: 'n4m:preprocessing.scaling.row_l2_normalize' }))).rejects.toThrow()
  })

  it('projects raw X even when a DatasetView request accidentally contains preprocessing steps', async () => {
    const ds = dataset()
    const methods = await load_methods_wasm()
    const expected = methods.preflightPca(asMatrix(ds), 4)
    const result = await runPreview(request(ds, { operator: 'n4m:preprocessing.scatter.snv', projection: true }))
    expect(outputRows(result)[0]).not.toEqual(Array.from(ds.X.subarray(0, ds.nFeatures)))
    expect(result.projection?.coordinates.map((row) => Array.from(row)).flat()).toEqual(Array.from(expected.scores.data))
    const fractions = Array.from(expected.eigenvalues, (value, index) => expected.unresolved[index] ? NaN : value / expected.fullMoments[0])
    expect(result.projection?.explained).toEqual(fractions)
  })

  it('identifies unresolved native PCA components instead of displaying zero explained variance', async () => {
    const ds = dataset()
    ds.X = Float64Array.from(Array.from({ length: ds.nSamples }, (_, row) => [row, row * 2, row * 3, row * 4]).flat())
    const methods = await load_methods_wasm()
    const expected = methods.preflightPca(asMatrix(ds), 4)
    const unresolved = Array.from(expected.unresolved).flatMap((flag, index) => flag ? [index] : [])
    expect(unresolved.length).toBeGreaterThan(0)
    const result = await runPreview(request(ds, { projection: true }))
    for (const index of unresolved) {
      expect(Number.isNaN(result.projection?.explained?.[index])).toBe(true)
      expect(result.warnings?.join(' ')).toContain(`PC${index + 1}`)
    }
    expect(result.warnings?.join(' ')).toContain('explained variance is unavailable')
  })

  it.each(['regression', 'classification', 'groups', 'repeated-scans', 'no-train', 'missing-target', 'missing-label'] as const)('matches the run native CV path for %s', async (profile) => {
    const ds = dataset()
    const cv: Cv = { folds: 3, seed: 97, strategy: 'auto' }
    if (profile === 'classification' || profile === 'missing-label') {
      ds.taskType = 'binary'
      ds.y = Float64Array.from(ds.y, (_, row) => row % 2)
      ds.classes = ds.sampleIds.map((_, row) => row % 2 ? 'B' : 'A')
      if (profile === 'missing-label') ds.classes[2] = ''
    }
    if (profile === 'groups') {
      cv.strategy = 'group'
      ds.groupIds = ds.sampleIds.map((_, row) => row < 12 ? `train-group-${Math.floor(row / 3)}` : `heldout-${row}`)
    }
    if (profile === 'repeated-scans') {
      ds.sampleIds = ds.sampleIds.map((id, row) => row < 12 ? `physical-${Math.floor(row / 2)}` : id)
      ds.y = Float64Array.from(ds.y, (value, row) => row < 12 ? Math.floor(row / 2) + 1 : value)
    }
    if (profile === 'no-train') ds.partitions = ds.partitions.map((partition) => partition === 'train' ? 'test' : partition)
    if (profile === 'missing-target') ds.y[2] = NaN
    const result = await runPreview(request(ds, { cv }))
    if (profile === 'no-train') {
      expect(result.folds).toBeNull()
      expect(result.warnings?.join(' ')).toContain('no train sample')
      return
    }
    const cohort = trainRowsOf(ds)
    const type = ds.taskType === 'binary' ? 'n4m:models.classification.pls_lda' : 'n4m:models.regularized.ridge'
    const run = await new MainEngine().run(ds, { name: 'preview', cv, steps: [], model: { id: 'm', type, params: {} } })
    expect(result.folds!.folds.map(f => new Set(f.test.map(i => ds.sampleIds[i]))))
      .toEqual(run.folds.map(f => new Set(f.predictions.map(p => p.sampleId))))
    const assigned = result.folds!.folds.flatMap((fold) => fold.test)
    expect(assigned.sort((a, b) => a - b)).toEqual([...cohort].sort((a, b) => a - b))
    expect(assigned).not.toContain(12)
    expect(assigned).not.toContain(13)
    if (profile === 'missing-target' || profile === 'missing-label') expect(assigned).not.toContain(2)
    for (const fold of result.folds!.folds) {
      expect(fold.test.some((row) => fold.train.includes(row))).toBe(false)
      if (profile === 'classification') expect(new Set(fold.test.map((row) => ds.classes![row])).size).toBe(2)
      if (profile === 'repeated-scans') {
        for (let first = 0; first < 12; first += 2) expect(fold.test.includes(first)).toBe(fold.test.includes(first + 1))
      }
      if (profile === 'groups') {
        const testGroups = new Set(fold.test.map((row) => ds.groupIds![row]))
        expect(fold.train.some((row) => testGroups.has(ds.groupIds![row]))).toBe(false)
      }
    }
    expect(result.warnings?.join(' ')).toContain('seed 97')
    expect(result.warnings?.join(' ')).toContain(`strategy ${cv.strategy}`)
  })

  it('retains an explicit native refusal instead of inventing folds for an impossible group protocol', async () => {
    const ds = dataset()
    ds.groupIds = ds.sampleIds.map((_, row) => row < 12 ? `group-${Math.floor(row / 4)}` : `heldout-${row}`)
    const result = await runPreview(request(ds, { cv: { folds: 5, seed: 97, strategy: 'group' } }))
    expect(result.folds).toBeNull()
    expect(result.warnings?.join(' ')).toContain('DAG-ML preview folds refused:')
  })

  it('uses dataset-declared folds before training', async () => {
    const ds = dataset()
    ds.folds = [8, 3].map((foldId, i) => ({ foldId, valSampleIds: ds.sampleIds.slice(i * 6, i * 6 + 6) }))
    const result = await runPreview(request(ds, { cv: { folds: 3, seed: 17, strategy: 'sample' } }))
    expect(result.folds?.folds.map(f => f.label)).toEqual(['Fold 8', 'Fold 3'])
    expect(result.folds?.folds.map(f => f.test)).toEqual([[0, 1, 2, 3, 4, 5], [6, 7, 8, 9, 10, 11]])
  })

  it('leaves rows with missing spectral values out of the preview, flagged and mapped back to dataset rows', async () => {
    const ds = dataset()
    const complete = dataset()
    const missing = [3, 13]
    for (const row of missing) ds.X[row * ds.nFeatures + 1] = NaN
    const kept = Array.from({ length: ds.nSamples }, (_, row) => row).filter((row) => !missing.includes(row))
    const methods = await load_methods_wasm()
    const cv: Cv = { folds: 3, seed: 17, strategy: 'sample' }
    const result = await runPreview(request(ds, { operator: 'n4m:preprocessing.scatter.snv', projection: true, cv }))
    expect(result.rows).toEqual(kept) // dataset rows of the output rows; nothing is filled
    expect(outputRows(result)).toHaveLength(kept.length)
    expect(outputRows(result).flat().every(Number.isFinite)).toBe(true)
    // the owner PCA of exactly the complete raw rows
    const raw = Float64Array.from(kept.flatMap((row) => Array.from(complete.X.subarray(row * ds.nFeatures, (row + 1) * ds.nFeatures))))
    const expected = methods.preflightPca({ data: raw, rows: kept.length, cols: ds.nFeatures }, 4)
    expect(result.projection?.coordinates.map((row) => Array.from(row)).flat()).toEqual(Array.from(expected.scores.data))
    // fold rows are output rows, all within the kept rows, and the incomplete train row 3 is in none
    const foldRows = result.folds!.folds.flatMap((fold) => [...fold.train, ...fold.test])
    expect(foldRows.every((row) => row >= 0 && row < kept.length)).toBe(true)
    expect(foldRows.map((row) => kept[row])).not.toContain(3)
    expect(result.warnings?.join(' ')).toContain('2 samples left out: missing values. This preview (preprocessing, PCA and folds) is computed on the 12 of 14 samples with complete spectra')
    expect(result.warnings?.join(' ')).not.toMatch(/preflight/i)
    expect(Number.isNaN(ds.X[3 * ds.nFeatures + 1])).toBe(true) // the dataset is not altered
  })

  it('states that no complete spectrum exists instead of failing inside Methods', async () => {
    const ds = dataset()
    for (let row = 0; row < ds.nSamples; row++) ds.X[row * ds.nFeatures] = NaN
    await expect(runPreview(request(ds, { projection: true }))).rejects.toThrow(/Every sample has a missing spectral value/)
  })
})

it('keeps unitless header numbers in the preview and builds folds', async () => {
  const ds = { ...dataset(), axisUnit: 'unspecified' }
  const view = await runPreview(request(ds, { operator: 'n4m:preprocessing.scatter.snv', projection: true, cv: { folds: 3, seed: 7 } }))
  expect(view.wavelengths).toEqual(ds.axis)
  expect(view.unit).toBe('unspecified')
  expect(view.folds?.folds).toHaveLength(3)
  expect(view.projection?.coordinates).toHaveLength(ds.nSamples)
})
