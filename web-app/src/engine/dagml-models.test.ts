import { load_methods_wasm } from 'nirs4all'
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { MainEngine } from './main-engine'
import { DagMlEngine } from './dagml-engine'
import { defaultParams, modelsForTask, nodeByType } from '@/catalog/nodes'
import { loadSampleDataset } from '@/data/samples'
import type { MaterializedDataset } from './types'
import { initSync as initDagMl } from './wasm/dagml/dag_ml_wasm.js'
import { initSync as initData } from './wasm/dagml-data/dag_ml_data_wasm.js'
import { initSync as initDatasets } from './wasm/datasets/nirs4all_datasets_wasm.js'

beforeAll(() => {
  // Node cannot fetch file:// WASM assets; initialize the same staged modules
  // from bytes before the aggregate's cached loaders are invoked.
  initDagMl({ module: readFileSync(new URL('./wasm/dagml/dag_ml_wasm_bg.wasm', import.meta.url)) })
  initData({ module: readFileSync(new URL('./wasm/dagml-data/dag_ml_data_wasm_bg.wasm', import.meta.url)) })
  initDatasets({ module: readFileSync(new URL('./wasm/datasets/nirs4all_datasets_wasm_bg.wasm', import.meta.url)) })
})

it.each(['corn', 'anopheles'] as const)('rejects imported survival models on %s before scoring', async sample => {
  const ds = await loadSampleDataset(sample)
  const type = 'n4m:models.heads.pls_cox'
  await expect(new DagMlEngine({ profile: 'strict-wasm' }).run(ds, {
    name: 'Cox', steps: [], cv: { folds: 3, seed: 7 }, model: { id: 'm', type, params: defaultParams(type) },
  })).rejects.toThrow(/PLS Cox requires survival time and event targets/)
})

it('preserves the unscaled Canonical prediction on Corn with the editor defaults', async () => {
  const ds = await loadSampleDataset('corn')
  const type = 'n4m:models.pls.pls_canonical'
  const params = defaultParams(type)
  expect(params).toMatchObject({ n_components: 1, scale_x: false, scale_y: false })
  const run = await new MainEngine().run(ds, { name: 'Canonical', steps: [], cv: { folds: 3, seed: 7 }, model: { id: 'm', type, params } })
  expect(run.refit.predictions[0].predicted).toBeCloseTo(8.19065990517033, 10)
})

it('uses PLS-SVD scores before regression and replays the saved transform', async () => {
  const ds = await loadSampleDataset('corn')
  const engine = new MainEngine({ profile: 'strict-wasm' })
  const step = { id: 'svd', type: 'n4m:models.pls.pls_svd', params: { n_components: 1 } }
  expect(nodeByType(step.type)?.category).toBe('preprocessing')
  expect(modelsForTask('regression')).not.toContain(nodeByType(step.type))
  const result = await engine.run(ds, {
    name: 'PLS-SVD then Ridge', steps: [step],
    model: { id: 'model', type: 'n4m:models.regularized.ridge', params: { alpha: 1 } },
    cv: { folds: 3, seed: 42 },
  })
  const saved = await engine.exportModel(result.model, { allowTrainingRows: false })
  const replay = await engine.predict(saved, ds.X, ds.nSamples, ds.nFeatures)
  expect(replay.values.every(Number.isFinite)).toBe(true)
  expect(new Set(replay.values).size).toBeGreaterThan(1)
  for (const row of result.refit.predictions) {
    expect(replay.values[ds.sampleIds.indexOf(row.sampleId)]).toBe(row.predicted)
  }
})

describe('model-only classification through the real WASM scheduler', () => {
  it.each([2, 3])('declares all %i class-score columns and assembles OOF once per sample', async (nClasses) => {
    const nSamples = 24
    const nFeatures = 4
    const labels = Array.from({ length: nSamples }, (_, i) => `class-${i % nClasses}`)
    const ds: MaterializedDataset = {
      nSamples, nFeatures,
      X: Float64Array.from({ length: nSamples * nFeatures }, (_, offset) => {
        const row = Math.floor(offset / nFeatures)
        const col = offset % nFeatures
        return (col === row % nClasses ? 2 : 0) + Math.sin(row + col) * 0.05
      }),
      y: Float64Array.from({ length: nSamples }, (_, i) => i % nClasses),
      classes: labels,
      taskType: nClasses === 2 ? 'binary' : 'multiclass',
      targetName: 'species',
      sampleIds: labels.map((_, i) => `sample-${i}`),
      partitions: labels.map(() => 'train'),
      axis: [1, 2, 3, 4],
      axisUnit: 'index',
    }
    if (nClasses === 2) ds.folds = [8, 3].map((foldId, i) => ({ foldId, valSampleIds: ds.sampleIds.slice(i * 12, i * 12 + 12) }))
    const result = await new DagMlEngine({ profile: 'strict-wasm' }).run(ds, {
      name: 'Ridge classification', steps: [],
      model: { id: 'model', type: 'n4m:models.regularized.ridge', params: { alpha: 1 } },
      cv: { folds: 3, seed: 42 },
    })
    expect(result.cv?.predictions).toHaveLength(nSamples)
    expect(new Set(result.cv?.predictions.map((row) => row.sampleId)).size).toBe(nSamples)
    expect(result.cv?.metrics.accuracy).toBe(1)
    if (ds.folds) expect(result.folds.map(f => f.name)).toEqual(['Fold 8', 'Fold 3'])
    else expect(result.folds).toHaveLength(3)
    expect(result.model.classes).toEqual(Array.from({ length: nClasses }, (_, i) => `class-${i}`))
    expect(result.lineage).toMatchObject({ executed: true, dataProvider: { status: 'materialized' } })
    expect(result.diagnostics ?? []).toEqual([])
  })

  it('preserves a native fit refusal across the scheduler callback instead of claiming fallback success', async () => {
    const ds = await loadSampleDataset('corn')
    await expect(new DagMlEngine({ profile: 'strict-wasm' }).run(ds, {
      name: 'Ridge PLS invalid regularization', steps: [],
      model: { id: 'model', type: 'n4m:models.regularized.ridge_pls', params: { n_components: 10, ridge_lambda: -1 } },
      cv: { folds: 5, seed: 42 },
    })).rejects.toThrow(/invalid value for parameter 'ridge_lambda'/)
  })
})


it('continues native model-only sweeps after a failing variant without duplicating OOF', async () => {
  const ds = await loadSampleDataset('corn')
  const result = await new DagMlEngine({ profile: 'strict-wasm' }).run(ds, {
    name: 'mixed native variants', steps: [],
    model: { id: 'model', type: 'n4m:models.regularized.ridge_pls', params: { n_components: 2 },
      sweeps: { ridge_lambda: { type: 'or', choices: [-1, 1] } } },
    cv: { folds: 3, seed: 42 },
  })
  expect(result.variantCount).toBe(2)
  expect(result.variants).toHaveLength(1)
  expect(result.variants![0].selected).toBe(true)
  expect(result.model.dsl.model?.params.ridge_lambda).toBe(1)
  const ids = result.cv!.predictions.map((row) => row.sampleId)
  expect(ids.length).toBe(ds.partitions.filter((part) => part === 'train').length)
  expect(new Set(ids).size).toBe(ids.length)
  expect(result.lineage).toMatchObject({ executed: true })
  expect(result.lineage).not.toMatchObject({ schedulerFallback: true })
})


it('stops a native variant search on backend failure instead of trying another variant', async () => {
  const methods = await load_methods_wasm()
  const failure = new methods.N4mError(methods.Status.ERR_BACKEND_UNAVAILABLE, 'backend unavailable')
  const fit = vi.spyOn(methods.NativeEstimator.prototype, 'fit').mockImplementationOnce(() => { throw failure })
  try {
    const ds = await loadSampleDataset('corn')
    await expect(new DagMlEngine({ profile: 'strict-wasm' }).run(ds, {
      name: 'fatal native variants', steps: [],
      model: { id: 'model', type: 'n4m:models.regularized.ridge_pls', params: { n_components: 2 },
        sweeps: { ridge_lambda: { type: 'or', choices: [0.1, 1] } } },
      cv: { folds: 3, seed: 42 },
    })).rejects.toMatchObject({ name: 'RtErrorException', rtError: { message: expect.stringContaining('backend unavailable') } })
    expect(fit).toHaveBeenCalledTimes(1)
  } finally { fit.mockRestore() }
})

it('continues a native preprocessing generator after an invalid training transform', async () => {
  const corn = await loadSampleDataset('corn')
  const ds = { ...corn, nFeatures: 6, axis: corn.axis.slice(0, 6),
    X: Float64Array.from({ length: corn.nSamples * 6 }, (_, i) => corn.X[Math.floor(i / 6) * corn.nFeatures + i % 6]) }
  const result = await new DagMlEngine({ profile: 'strict-wasm' }).run(ds, {
    name: 'mixed preprocessing variants', steps: [],
    containers: [{ id: 'g', container: 'generator', mode: 'or', branches: [
      { id: 'invalid', steps: [{ id: 'sg', type: 'n4m:preprocessing.derivatives.savitzky_golay', params: { window_length: 17, polyorder: 2, mode: 'interp' } }] },
      { id: 'valid', steps: [{ id: 'snv', type: 'n4m:preprocessing.scatter.snv', params: {} }] },
    ] }],
    model: { id: 'm', type: 'n4m:models.regularized.ridge', params: { alpha: 1 } }, cv: { folds: 3, seed: 42 },
  })
  expect(result.variantCount).toBe(2)
  expect(result.variants).toHaveLength(1)
  expect(result.model.dsl.steps.map((step) => step.type)).toEqual(['n4m:preprocessing.scatter.snv'])
})


it('records resolved parameters for outer generator variants with a single-choice inner sweep', async () => {
  const ds = await loadSampleDataset('corn')
  const result = await new DagMlEngine({ profile: 'strict-wasm' }).run(ds, {
    name: 'resolved generator metadata', steps: [],
    containers: [{ id: 'g', container: 'generator', mode: 'or', branches: [
      { id: 'raw', steps: [] },
      { id: 'snv', steps: [{ id: 'snv', type: 'n4m:preprocessing.scatter.snv', params: {} }] },
    ] }],
    model: { id: 'm', type: 'n4m:models.pls.pls_regression', params: { n_components: 10 },
      sweeps: { n_components: { type: 'or', choices: [2] } } },
    cv: { folds: 3, seed: 42 },
  })
  expect(result.variants).toHaveLength(2)
  for (const variant of result.variants!) {
    expect(variant.pipeline!.model!.params.n_components).toBe(2)
    expect(variant.pipeline!.model!.sweeps).toBeUndefined()
  }
  expect(result.model.dsl.model!.params.n_components).toBe(2)
})

describe('a choice between alternatives', () => {
  const alternatives = (names: string[], cv?: { folds: number; seed: number }) => ({
    name: 'choice', steps: [],
    containers: [{ id: 'g', container: 'generator' as const, mode: 'or' as const, branches: names.map((name) => ({
      id: name, steps: name === 'raw' ? [] : [{ id: name, type: `n4m:preprocessing.scatter.${name}`, params: {} }] })) }],
    model: { id: 'm', type: 'n4m:models.pls.pls_regression', params: { n_components: 4 } }, cv,
  })
  const run = async (dsl: ReturnType<typeof alternatives>, y = (values: Float64Array, _test: boolean[]) => values) => {
    const ds = await loadSampleDataset('corn')
    return new DagMlEngine({ profile: 'strict-wasm' }).run({ ...ds, y: y(ds.y, ds.partitions.map((part) => part === 'test')) }, dsl)
  }

  it('is refused without cross-validation, which would leave only the test rows to choose', async () => {
    await expect(run(alternatives(['raw', 'snv']))).rejects.toThrow(/needs cross-validation/)
    expect((await run(alternatives(['snv']))).model.dsl.steps.map((step) => step.type)).toEqual(['n4m:preprocessing.scatter.snv'])
  })

  it('does not change with the targets of the test rows', async () => {
    const dsl = alternatives(['raw', 'snv', 'msc'], { folds: 3, seed: 42 })
    const [first, second] = [await run(dsl), await run(dsl, (values, test) => values.map((value, i) => test[i] ? -5 * value : value))]
    expect(second.refit.metrics.rmse).not.toBeCloseTo(first.refit.metrics.rmse!, 3)
    expect(second.variants!.map(({ selected, metrics }) => [selected, metrics])).toEqual(first.variants!.map(({ selected, metrics }) => [selected, metrics]))
  })
})
