import { resolveObjectURL } from 'node:buffer'
import { readFileSync } from 'node:fs'
import { defaultPipeline } from '@/catalog/build'
import { defaultParams } from '@/catalog/nodes'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { dataset as openDataset, export as exportCore, load_model, operator, predict, results, run } from 'nirs4all'
import { fileView, ingestFiles } from '@/data/wasm-io'
import { backgroundFor, rowSourceOptions, modelTargetNames } from '@/components/explain/explainView'
import { exportN4aContainer, parseN4aFile } from '@/lib/n4a'
import { normalizeImportedPipeline } from '@/components/pipeline/_helpers'
import { downloadPipeline, downloadRunCsv, downloadRunJson } from '@/lib/download'
import { loadSession, saveSession } from '@/lib/persist'
import { DagMlEngine } from './dagml-engine'
import { runResultToRtResultEnvelope } from './rt-result'
import { countVariants, recipeInput, usesCoreRun, validationSteps } from './core-recipe'
import { isCoreModel } from './core-run'
import { MainEngine } from './main-engine'
import type { ContainerNode, MaterializedDataset, ParamSweep, PipelineBranch, PipelineDSL, PipelineStep, StepVariant } from './types'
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

const engine = new MainEngine({ mainThread: false })
const indices = Array.from({ length: 24 }, (_, i) => i)
const rows: MaterializedDataset = {
  X: Float64Array.from(indices.flatMap(i => [i, i % 3, Math.sin(i)])),
  y: Float64Array.from(indices, i => i * i % 17), nSamples: 24, nFeatures: 3,
  axis: [0, 1, 2], axisUnit: 'index', sampleIds: indices.map(i => 'é-' + i),
  partitions: indices.map(i => i < 20 ? 'train' : 'test'), taskType: 'regression', targetName: 'y',
}
const step = (type: string, params = {}): PipelineStep => ({ type, id: type, params })
const ridge = step('n4m:models.regularized.ridge', { alpha: 0.1 })
const pls = step('n4m:models.pls.pls_regression', { n_components: 2 })
const snv = step('n4m:preprocessing.scatter.snv')
const base: PipelineDSL = { name: 'recipe', cv: { folds: 3, seed: 7 }, steps: [], model: ridge }

async function download(save: () => void) {
  let blob: Blob | undefined
  vi.stubGlobal('document', { createElement: () => ({ click(this: { href: string }) { blob = resolveObjectURL(this.href) } }) })
  try { save() } finally { vi.unstubAllGlobals() }
  return blob!.text()
}

async function reopen(pipeline: PipelineDSL) {
  return normalizeImportedPipeline(JSON.parse(await download(() => downloadPipeline(pipeline))))
}

describe('Core page recipes', () => {
  it.each(['numeric', 'text'])('retains %s classes and probability column identities across the host container', async kind => {
    const y = Float64Array.from(indices, i => i % 2 ? 10 : 2)
    const classes = Array.from(y, v => (kind === 'text' ? 'c' : '') + v)
    const ds: MaterializedDataset = { ...rows, classes, yRaw: kind === 'numeric' ? y : undefined,
      y: Float64Array.from(y, v => v === 10 ? 0 : 1), taskType: 'binary' }
    const run = await engine.run(ds, { ...base, model: step('n4m:models.classification.pls_logistic', { n_components: 1 }) })
    if (!isCoreModel(run.model)) throw Error('missing Core record')
    const fit = await load_model(run.model.state.core)
    const order = [...new Set(classes)].sort()
    expect(run.model.classes).toEqual(order)
    if (kind === 'numeric') expect(await results(fit, 'classes')).toEqual([2, 10])
    const heldout = ds.X.slice(60)
    const owner = await predict(fit, { data: heldout, rows: 4, cols: 3 })
    const expected = (owner.y_proba as number[][]).map(row => order.map(label => row[owner.class_names!.map(String).indexOf(label)]))
    const bytes = await exportN4aContainer(run, await engine.exportModel(run.model, { allowTrainingRows: false }))
    const loaded = await parseN4aFile(new File([Uint8Array.from(bytes)], 'model.n4a'))
    const replay = await engine.predict(loaded.model, heldout, 4, 3)
    expect(replay.labels).toEqual(owner.y_pred.map(String))
    expect(run.refit.predictions.map(p => p.actualLabel)).toEqual(classes.slice(20))
    expect(run.refit.predictions.map(p => p.predictedLabel)).toEqual(replay.labels)
    expect(run.refit.predictions.map(p => p.probabilities)).toEqual(expected)
    expect(replay.probabilities).toEqual(expected)
    const wire = runResultToRtResultEnvelope(run)
    expect(wire.predictions.at(-1)).toMatchObject({ partition: 'test', sample_indices: [20, 21, 22, 23], y_proba: expected })
    expect(wire.reports[1].fold_id).toBe('fold0')
    expect(run.cv!.predictions).toHaveLength(20)
    for (const p of run.folds.flatMap(f => f.predictions)) {
      expect(p.actualLabel).toBe(classes[ds.sampleIds.indexOf(p.sampleId)])
      expect(p.probabilities![order.indexOf(p.predictedLabel!)]).toBe(Math.max(...p.probabilities!))
    }
  })

  it('trains on a file whose header numbers have no unit', async () => {
    const run = await engine.run({ ...rows, axis: [1100, 1101.5, 1103], axisUnit: 'unspecified' }, base)
    expect(run.model.features).toEqual({ names: ['1100', '1101.5', '1103'], axis: [1100, 1101.5, 1103], unit: 'unspecified' })
    expect(run.refit.metrics.rmse).toBe((await engine.run(rows, base)).refit.metrics.rmse)
  })

  it.each([false, true])('joins class probabilities by sample with unequal counts=%s', async unequal => {
    const yRaw = Float64Array.from(indices, i => i % 4 < 2 ? 2 : 10)
    const ds: MaterializedDataset = { ...rows, yRaw, classes: Array.from(yRaw, String),
      y: Float64Array.from(yRaw, v => v === 10 ? 0 : 1), taskType: 'binary',
      sampleIds: indices.map(i => unequal && i === 0 ? 'single' : 'pair-' + (i >> 1)) }
    const run = await engine.run(ds, { ...base, model: step('n4m:models.classification.pls_logistic', { n_components: 1 }) })
    const samples = run.cv!.predictions
    expect(samples).toHaveLength(unequal ? 11 : 10)
    // Equal scans vote, and a vote has no probabilities. The mean of the scans can name another class.
    expect(samples.every(p => p.probabilities?.length === (unequal ? 2 : undefined))).toBe(true)
    expect(run.cv!.metrics.accuracy).toBe(samples.filter(p => p.actualLabel === p.predictedLabel).length / samples.length)
    const heldout = run.rawObservationPredictions!.heldout
    const replay = await engine.predict(run.model, rows.X.slice(60), 4, 3)
    expect(heldout.labels).toEqual(replay.labels)
    expect(heldout.probabilities).toEqual(replay.probabilities)
    if (unequal) for (const [i, sample] of run.refit.predictions.entries()) {
      for (const [j, probability] of sample.probabilities!.entries()) {
        expect(probability).toBeCloseTo((replay.probabilities![2*i][j] + replay.probabilities![2*i+1][j]) / 2, 12)
      }
    }
  })

  it('shows a failed variant and retains only the winning validation rows', async () => {
    const run = await engine.run(rows, { ...base, model: { ...pls,
      sweeps: { n_components: { type: 'or', choices: [1, 5] } } } })
    expect(run.warnings?.join(' ')).toContain('1 of 2 variants failed')
    expect(run.variantCount).toBe(2)
    expect(run.cv!.predictions).toHaveLength(20)
    expect(run.variants?.map(v => v.pipeline?.model?.params.n_components)).toEqual([1])
  })

  const branches = [{ id: 'plain', steps: [] }, { id: 'scaled', steps: [snv] }]
  const generator = { id: 'g', container: 'generator' as const, branches }
  const stack = { id: 's', container: 'merge' as const, output: 'predictions' as const,
    branches: [{ id: 'a', steps: [ridge] }, { id: 'b', steps: [pls] }] }
  const sweep = (...choices: number[]) => ({ type: 'or' as const, choices })
  const settings = { ...ridge, sweeps: { alpha: sweep(0.1, 10, 1000) } }
  const tuning = { n_trials: 3, model_params: { alpha: ['float', 0.1, 10] } }
  it('retains every current DSL field through download and browser storage', async () => {
    const full = (id: string, type: string): Required<PipelineStep> => ({
      id, type, params: {}, finetune_params: tuning,
      variants: [{ label: 'alternative', type, params: {} } satisfies Required<StepVariant>],
      sweeps: { alpha: { type: 'log_range', from: 1, to: 5, step: 2, count: 3, choices: [true, 'a', 1] } satisfies Required<ParamSweep> },
    })
    const branch: Required<PipelineBranch> = { id: 'a', optional: true, steps: [full('inner', ridge.type)] }
    const container: Required<ContainerNode> = {
      id: 'c', container: 'generator', mode: 'cartesian', count: 1, output: 'features', branches: [branch],
    }
    const pipeline: Required<Omit<PipelineDSL, 'finetune' | 'branch'>> = {
      name: 'All fields', split: step('n4m:splitters.kennard_stone', { test_size: 0.25 }), steps: [full('pre', snv.type)],
      model: full('model', ridge.type), containers: [container], finetune_params: { ...tuning, n_trials: 8 },
      generation: { strategy: 'zip', maxVariants: 12 } satisfies Required<NonNullable<PipelineDSL['generation']>>,
      cv: { folds: 12, seed: 7, strategy: 'sample' } satisfies Required<NonNullable<PipelineDSL['cv']>>,
    }
    expect(await reopen(pipeline)).toStrictEqual(pipeline)
    let saved: string
    vi.stubGlobal('localStorage', { getItem: () => saved, setItem: (_: string, value: string) => { saved = value } })
    try {
      saveSession({ pipeline })
      expect(loadSession().pipeline).toStrictEqual(pipeline)
    } finally { vi.unstubAllGlobals() }
  })
  it('keeps Core’s two search folds when the saved pipeline has no CV step', async () => {
    const ds = { ...rows, y: Float64Array.from(indices, i => (i * i + 5 * i) % 17) }
    const result = await engine.run(ds, await reopen({ ...base, cv: undefined, model: settings }))
    expect(result.folds).toHaveLength(2)
    expect(result.model.dsl.model!.params.alpha).toBe(10)
    expect(result.refit.metrics.rmse).toBeCloseTo(6.225065, 6)
    const lines = (await download(() => downloadRunCsv(result))).split('\n')
    expect(lines[1].split(',').at(-1)).toBe(String(result.refit.predictions[0].residual))
    const bytes = await exportN4aContainer(result, await engine.exportModel(result.model, { allowTrainingRows: false }))
    const loaded = await parseN4aFile(new File([Uint8Array.from(bytes)], 'model.n4a'))
    expect(loaded.model.dsl).toEqual(result.model.dsl)
  })
  it('reopens both optional axes of a Cartesian search', async () => {
    const spec = await reopen({ ...base, containers: [{ ...generator, mode: 'cartesian', branches: [
      { id: 'a', optional: true, steps: [snv] },
      { id: 'b', optional: true, steps: [step('n4m:preprocessing.derivatives.first_derivative')] },
    ] }] })
    const result = await engine.run(rows, spec)
    expect(result.variantCount).toBe(4)
    expect(result.cv?.metrics.rmse).toBeCloseTo(8.480780, 6)
  })
  it('reopens a stack with three Ridge tuning trials inside a branch', async () => {
    const spec = await reopen({ ...base, containers: [{ ...stack, branches: [
      { id: 'a', steps: [{ ...ridge, finetune_params: tuning }] }, stack.branches[1],
    ] }] })
    const result = await engine.run(rows, spec)
    expect(result.cv?.metrics.rmse).toBeCloseTo(6.980330, 6)
  })
  const tuned = { ...base, finetune_params: tuning, containers: [
    { id: 'c', container: 'concat_transform' as const, branches: [branches[1], { id: 'd', steps: [step('n4m:preprocessing.derivatives.first_derivative')] }] }, generator,
  ] }
  it('replays the final fit even when each validation fold chose a different alpha', async () => {
    const result = await engine.run(rows, tuned)
    expect(result.model.dsl.model!.params.alpha).toBeCloseTo(4.37212717078, 10)
    expect(result.variants!.find(v => v.selected)!.label).toMatch(/8\.844777.*0\.361694.*4\.372127/)
    expect(result.refit.metrics.rmse).toBeCloseTo(5.66865512, 7)
    expect((await engine.run(rows, result.model.dsl)).refit.metrics.rmse).toBeCloseTo(result.refit.metrics.rmse!, 10)
  })
  it('reports fold tuning without claiming the initial alpha was fitted', async () => {
    const result = await engine.run(rows, tuned)
    const other = result.variants!.find(v => !v.selected)!
    expect(other.label).toContain('alpha chosen in each fold')
    expect(other.pipeline!.model!.params.alpha).toBeUndefined()
    expect(other.pipeline!.model!.finetune_params).toEqual(tuning)
  })
  it.each([base.cv, undefined])('explains the split rows and uses the fitted background with CV %j', async cv => {
    const result = await engine.run(rows, { ...base, cv, model: pls, split: step('n4m:splitters.kennard_stone', { test_size: 0.25 }) })
    const held = result.refit.predictions.map(p => p.sourceIndex)
    const options = rowSourceOptions(result.model, null, rows)
    expect(held).toEqual([1, 4, 7, 10, 13, 16])
    expect(options[0].rows.sourceIndices).toEqual(held)
    expect(backgroundFor(options, options[0]).rows.sourceIndices).toEqual(indices.filter(i => !held.includes(i)))
  })
  it.each([
    { values: [10], alpha: 10, test: 5.06399715 },
    { values: [10, 1000], alpha: 1000, test: 5.24345341 },
  ])('uses the owner folds for a search without a split ($values)', async ({ values, alpha, test }) => {
    const result = await engine.run(rows, { ...base, cv: undefined, model: { ...ridge, sweeps: { alpha: sweep(...values) } } })
    expect(result.folds).toHaveLength(2)
    expect(result.warnings?.join(' ')).toContain('two folds')
    expect(result.model.dsl.model!.params.alpha).toBe(alpha)
    expect(result.refit.metrics.rmse).toBeCloseTo(test, 7)
  })
  it('keeps tuning enabled without a split', async () => {
    const result = await engine.run(rows, { ...base, cv: undefined, finetune_params: tuning })
    expect(result.folds).toHaveLength(2)
    expect(result.warnings?.join(' ')).toContain('two folds')
    expect(result.refit.metrics.rmse).toBeCloseTo(5.05869528, 7)
  })
  it('refuses tuning the adapter cannot perform', async () => {
    const ds = { ...rows, taskType: 'binary' as const, classes: indices.map(i => String(i % 2)), y: Float64Array.from(indices, i => i % 2) }
    await expect(engine.run(ds, { ...base, model: { ...pls, finetune_params: { n_trials: 2, model_params: { n_components: ['int', 1, 2] } } } })).rejects.toThrow(/remove|choose/i)
  })
  it.each([base.cv, undefined])('downloads class labels without residuals with CV %j', async cv => {
    const yRaw = Float64Array.from(indices, i => [2, 10, 5][(i + Number(i >= 20)) % 3])
    const ds = { ...rows, taskType: 'multiclass' as const, yRaw, classes: Array.from(yRaw, String), y: Float64Array.from(yRaw, v => [10, 2, 5].indexOf(v)) }
    const result = await engine.run(ds, { ...base, cv, model: step('n4m:models.classification.pls_logistic', { n_components: 1 }) })
    const lines = (await download(() => downloadRunCsv(result))).split('\n')
    const json = JSON.parse(await download(() => downloadRunJson(result)))
    expect(json.refit.predictions[1].residual).toBeNull()
    if (cv) expect(lines[2]).toBe('refit,é-21,10,5,')
    expect(lines.slice(1).every(line => line.endsWith(','))).toBe(true)
    if (cv) expect(result.refit.predictions.every(p => !Number.isFinite(p.residual))).toBe(true)
  })
  it('exports source positions for a fixed refit', async () => {
    const result = await engine.run(rows, { ...base, cv: undefined })
    expect(result.folds).toEqual([])
    expect(runResultToRtResultEnvelope(result).predictions.at(-1)!.sample_indices).toEqual([20, 21, 22, 23])
  })
  it('counts sweeps in a branch and the last model together', async () => {
    const spec = { ...base, model: { ...pls, sweeps: { n_components: sweep(1, 2) } },
      containers: [{ ...stack, branches: [{ id: 'a', steps: [{ ...ridge, sweeps: { alpha: sweep(0.1, 10) } }] }, stack.branches[1]] }] }
    const result = await engine.run(rows, spec)
    expect(result.variantCount).toBe(4)
    expect(await countVariants(spec, validationSteps(rows, spec.cv))).toBe(result.variantCount)
    expect(result.cv!.metrics.rmse).toBeCloseTo(6.80309429, 7)
  })
  const many = { ...base, steps: [snv], model: { ...ridge, sweeps: { alpha: sweep(...Array.from({ length: 65 }, (_, i) => i + 1)) } } }
  it('zips the parameters of a step that has variants', async () => {
    const unscaled = { label: 'unscaled', type: pls.type, params: { scale_x: false } }
    const zip = { ...base, generation: { strategy: 'zip' as const }, model: { ...pls, variants: [unscaled], sweeps: { n_components: sweep(1, 2) } } }
    const run = await engine.run(rows, zip)
    const plain = await engine.run(rows, { ...base, model: { ...pls, params: { scale_x: false }, sweeps: { n_components: sweep(1, 2) } } })
    expect(run.variants!.map(v => v.metrics.rmse)).toEqual(plain.variants!.map(v => v.metrics.rmse))
    expect(new Set(run.variants!.map(v => v.metrics.rmse)).size).toBe(2)
  })
  it('allows more than 64 zipped choices', async () => {
    expect(await countVariants({ ...many, generation: { strategy: 'zip' } })).toBe(65)
  })
  it('allows more than 64 choices on the adapter', async () => {
    expect((await new DagMlEngine().run(rows, many)).variantCount).toBe(65)
  })
  it('uses the single choice in a refit on the adapter', async () => {
    const model = { ...ridge, sweeps: { alpha: sweep(10) } }
    const result = await new DagMlEngine().run(rows, { ...base, cv: undefined, model })
    expect(result.model.dsl.model!.params.alpha).toBe(10)
    await expect(new DagMlEngine().run(rows, { ...base, cv: undefined, model: settings })).rejects.toThrow(/Turn cross-validation on/)
  })
  it('retains the adapter split for Explain', async () => {
    const result = await new DagMlEngine().run(rows, { ...base, model: pls, split: step('n4m:splitters.kennard_stone', { test_size: 0.25 }) })
    const options = rowSourceOptions(result.model, null, rows)
    expect(options[0].rows.sourceIndices).toEqual(result.refit.predictions.map(p => p.sourceIndex))
  })
  it('fits a proposed pipeline on the smallest supplied fold', async () => {
    const ds = { ...rows, nFeatures: 24, X: Float64Array.from({ length: 24 * 24 }, (_, i) => Math.sin(i) + Math.cos(i ** 2)), axis: indices,
      folds: [{ foldId: 8, valSampleIds: rows.sampleIds.slice(0, 4) }, { foldId: 3, valSampleIds: rows.sampleIds.slice(4, 20) }] }
    const pipeline = defaultPipeline('regression', ds)
    expect(pipeline.model!.params.n_components).toBe(4)
    expect((await engine.run(ds, pipeline)).cv?.metrics.n).toBe(20)
  })
  const cases: [string, Partial<PipelineDSL>, number][] = [
    ['feature branch settings', { model: settings, containers: [{ id: 'b', container: 'branch', branches }] }, 3],
    ['feature merge settings', { model: settings, containers: [{ id: 'm', container: 'merge', output: 'features', branches }] }, 3],
    ['stack settings', { containers: [stack], model: settings }, 3],
    ['after concat', { model: settings, containers: [{ id: 'c', container: 'concat_transform',
      branches: [branches[1], { id: 'd', steps: [step('n4m:preprocessing.derivatives.first_derivative')] }] }, generator] }, 6],
    ['tuned alternatives', { containers: [generator], finetune_params: { n_trials: 3, model_params: { alpha: ['float', 0.1, 10] } } }, 2],
    ['branch zip', { generation: { strategy: 'zip' }, model: { ...pls, sweeps: { n_components: sweep(1, 2) } },
      containers: [{ ...stack, branches: [{ id: 'a', steps: [{ ...ridge, sweeps: { alpha: sweep(0.1, 10) } }] }, stack.branches[1]] }] }, 2],
    ['or', { containers: [{ id: 'or', container: 'generator', branches }] }, 2],
    ['cartesian', { containers: [{ id: 'choices', container: 'generator', mode: 'cartesian', count: 2,
      branches: [{ id: 'snv', steps: [snv], optional: true }, { id: 'also', steps: [snv], optional: true }] }] }, 2],
    ['range', { model: { ...ridge, sweeps: { alpha: { type: 'range', from: 1, to: 3, step: 1 } } } }, 3],
    ['zip', { generation: { strategy: 'zip' }, model: { ...pls, sweeps: {
      n_components: { type: 'or', choices: [1, 2] }, scale_x: { type: 'or', choices: [true, false] },
    } } }, 2],
    ['tune', { finetune_params: { n_trials: 3, model_params: { alpha: ['float', 0.1, 10] } } }, 1],
    ['concat', { containers: [{ id: 'c', container: 'concat_transform', branches }] }, 1],
    ['filter', { steps: [step('n4m:filters.y_outlier')] }, 1],
    ['augmentation', { steps: [step('n4m:augmentation.noise.gaussian_noise')] }, 1],
    ['stack', { containers: [{ id: 'stack', container: 'merge', output: 'predictions',
      branches: [{ id: 'a', steps: [ridge] }, { id: 'b', steps: [pls] }] }] }, 1],
    ['tree', { model: step('MlJsDecisionTreeRegressor') }, 1],
    ['forest', { model: step('MlJsRandomForestRegressor', { n_estimators: 5 }) }, 1],
  ]
  it.each(cases)('scores and replays %s', async (_, edit, count) => {
    const run = await engine.run(rows, { ...base, ...edit })
    expect(isCoreModel(run.model)).toBe(true)
    expect(run.variantCount).toBe(count)
    if (edit.finetune_params) {
      expect(run.model.dsl.model!.params.alpha).not.toEqual(0.1)
      expect(run.model.dsl.finetune_params).toBeUndefined()
    }
    if (count > 1) {
      expect(run.variants).toHaveLength(count)
      const winners = run.variants!.filter(v => v.selected)
      expect(winners).toHaveLength(1)
      const winner = winners[0].pipeline!
      expect(winner).toEqual(run.model.dsl)
      const again = await engine.run(rows, winner)
      expect(Math.abs(winners[0].metrics.rmse! - again.cv!.metrics.rmse!)).toBeLessThanOrEqual(1e-9)
      expect(winners[0].metrics.rmse).toEqual(run.cv!.metrics.rmse)
      if (edit.generation && edit.containers) expect(run.variants!.map(v => [
        v.pipeline!.containers![0].branches[0].steps[0].params.alpha, v.pipeline!.model!.params.n_components,
      ])).toEqual([[0.1, 1], [10, 2]])
      if (edit.finetune_params) expect(winner.model!.params.alpha).toBeCloseTo(8.844777001315062, 10)
    }
    expect(run.folds.map(f => f.metrics.n!).reduce((a, b) => a + b)).toBe(20)
    const replay = await engine.predict(run.model, rows.X.slice(60), 4, 3)
    expect(Array.from(replay.values)).toEqual(run.refit.predictions.map(p => p.predicted))
  })
  it('keeps the fitted estimator available for importance after preprocessing', async () => {
    const { model } = await engine.run(rows, { ...base, steps: [snv], model: pls })
    const result = await engine.importance({ model, nFeatures: 3, statRows: {
      X: rows.X.slice(0, 60), nRows: 20, sourceIndices: indices.slice(0, 20), source: 'dataset_train_partition',
    } })
    expect(result.profiles.some(p => p.kind === 'vip')).toBe(true)
  })
  it('counts scans for ranking an unweighted estimator and displays physical scores', async () => {
    const ids = indices.map(i => 'unit-' + (i >> 1))
    ids[0] = 'single'
    const ds = { ...rows, sampleIds: ids, y: Float64Array.from(indices, i => i >> 1) }
    expect(usesCoreRun(ds, base)).toBe(true)
    const unweighted = await engine.run(ds, base)
    expect(unweighted.warnings?.join(' ')).toContain('ranking count every scan')
    expect(unweighted.cv!.metrics.n).toBe(11)
    expect(unweighted.refit.metrics.n).toBe(2)
    const weighted = { ...base, model: step('n4m:models.regularized.weighted_pls', { n_components: 1 }) }
    expect(usesCoreRun(ds, weighted)).toBe(true)
    const fit = await engine.run(ds, weighted)
    expect(fit.cv!.metrics.n).toBe(11)
    expect(fit.refit.metrics.n).toBe(2)
  })
  it('keeps test samples, groups and inconsistent references out of training', async () => {
    const groupIds = indices.map(i => 'g' + (i % 20))
    await expect(engine.run({ ...rows, groupIds }, base)).rejects.toThrow(/crosses Train\/Test/)
    await expect(engine.run({ ...rows, sampleIds: groupIds }, base)).rejects.toThrow(/held-out Test/)
    const pairs = indices.map(i => 'p' + (i >> 1))
    await expect(engine.run({ ...rows, sampleIds: pairs }, base)).rejects.toThrow(/different targets/)
  })

  it('propagates a refusal and cancellation without fitting a replacement', async () => {
    await expect(engine.run(rows, { ...base, cv: { folds: 35, seed: 7 } })).rejects.toThrow()
    const c = new AbortController()
    await expect(engine.run(rows, base, { signal: c.signal, onProgress: p => {
      if (p.phase === 'fit_cv') c.abort()
    } })).rejects.toThrow(/abort/i)
  })
})

it('keeps the KS validation rows out of the selected refit and export', async () => {
  const ds = { ...rows, partitions: Array(24).fill('train') }
  const run = await engine.run(ds, { ...base, cv: undefined, split: step('n4m:splitters.kennard_stone', { test_size: 0.25 }),
    model: { ...pls, sweeps: { n_components: { type: 'range', from: 1, to: 2, step: 1 } } } })
  expect(run.cv).toBeUndefined()
  expect(run.refit.scoreContext).toMatchObject({ evaluation: 'selection_validation', independent_test: false })
  expect(run.refit.predictions).toHaveLength(6)
  expect(run.variantCount).toBe(2)
  if (!isCoreModel(run.model)) throw Error('missing Core record')
  const query = await results(await load_model(run.model.state.core), 'query')
  expect(query.find((r: { fold_id: string }) => r.fold_id === 'final').sample_ids).toHaveLength(18)
  const model = await engine.exportModel(run.model, { allowTrainingRows: false })
  const replay = await engine.predict(model, ds.X, ds.nSamples, ds.nFeatures)
  for (const row of run.refit.predictions) expect(replay.values[ds.sampleIds.indexOf(row.sampleId)]).toBeCloseTo(row.predicted, 10)
})

it.each(['n4m:models.pls.kernel', 'MlJsKNeighborsClassifier'])('gates export of %s on consent', async type => {
  const ds: MaterializedDataset = type.startsWith('Ml') ? { ...rows, taskType: 'binary', classes: indices.map(i => String(i % 2)), y: Float64Array.from(indices, i => i % 2) } : rows
  const run = await engine.run(ds, { ...base, model: step(type, type.startsWith('Ml') ? { n_neighbors: 3 } : { n_components: 1 }) })
  expect(isCoreModel(run.model)).toBe(true)
  expect((run.model.state as { retainedSteps: string[] }).retainedSteps).toHaveLength(1)
  await expect(engine.exportModel(run.model, { allowTrainingRows: false })).rejects.toThrow(/consent/)
  const model = await engine.exportModel(run.model, { allowTrainingRows: true })
  expect((await engine.predict(model, rows.X.slice(60), 4, 3)).values).toHaveLength(4)
})

it('projects the final AOM choices for the inspector', async () => {
  const run = await engine.run(rows, { ...base, model: step('n4m:aom_pop.aom_pls', { max_components: 1, cv: 2 }) })
  expect(run.model.state).toMatchObject({ aomSelection: { criterion: 'cv_rmse', ranking: expect.arrayContaining([expect.objectContaining({ score: expect.any(Number) })]) } })
})

it('explains a saved model with unitless numeric column names and the original source rows', async () => {
  const axis = [1100, 1101.5, 1103]
  const run = await engine.run({ ...rows, axis, axisUnit: 'unspecified' }, { ...base, model: pls })
  const bytes = await exportN4aContainer(run, await engine.exportModel(run.model, { allowTrainingRows: false }))
  const { model } = await parseN4aFile(new File([Uint8Array.from(bytes)], 'model.n4a'))
  const heldout = { X: rows.X.slice(60), nRows: 4, sourceIndices: indices.slice(20), source: 'predicted_rows' as const }
  const background = { X: rows.X.slice(0, 9), nRows: 3, sourceIndices: indices.slice(0, 3), source: 'dataset_train_partition' as const }
  const replay = await engine.predict(model, heldout.X, 4, 3, axis.map(String))
  const req = { model, nFeatures: 3, rows: heldout, background, featureNames: axis.map(String), axis: { values: axis, unit: 'unspecified' }, grouping: { kind: 'per_feature' as const } }
  for (const method of ['permutation_shap', 'kernel_shap', 'exact_shap', 'linear_shap', 'occlusion', 'lime', 'gradient'] as const) {
    const progress: number[] = []
    const { envelope } = await engine.explain({ ...req, method }, { onProgress: p => progress.push(p.done) })
    expect(envelope.axis.kind).toBe('feature_index')
    expect(envelope.feature_names).toEqual(axis.map(String))
    expect(envelope.rows.sample_indices).toEqual(heldout.sourceIndices)
    expect(envelope.kind).toBe(method)
    envelope.prediction.forEach(([value], i) => expect(value).toBeCloseTo(replay.values[i], 10))
    expect(progress.length).toBeGreaterThan(0)
  }
  const controller = new AbortController()
  await expect(engine.explain(req, { signal: controller.signal, onProgress: () => controller.abort() })).rejects.toThrow(/abort/i)
})

it('proposes a number of components that the dataset allows', () => {
  const components = (nFeatures: number, n: number) => {
    const ds = { ...rows, nFeatures, nSamples: n, partitions: Array(n).fill('train') }
    return defaultPipeline('regression', ds).model!.params.n_components
  }
  expect([components(4, 12), components(700, 12), components(700, 60), components(1, 60)]).toEqual([4, 8, 12, 1])
})

it('applies the editor Kennard-Stone node before CV on Corn training files', async () => {
  const files = ['Xtrain.csv', 'Ytrain.csv'].map(name => ({
    name, bytes: new Uint8Array(readFileSync(new URL('../data/demo/corn/' + name, import.meta.url))),
  }))
  const { dataset } = await ingestFiles(files, 'Corn')
  const type = 'n4m:splitters.kennard_stone'
  const run = await engine.run(structuredClone(dataset), { ...defaultPipeline('regression'), split: step(type, defaultParams(type)) })
  expect(run.refit.name).toMatch(/test/)
  expect(run.refit.predictions.length).toBeGreaterThan(0)
  expect(run.cv!.predictions.length + run.refit.predictions.length).toBe(60)
  expect(run.folds).toHaveLength(5)
  expect(run.warnings).toEqual([expect.stringContaining('15 of the 60 training rows')])

  // Every fourth row is a test row. The split chooses among all sixty rows.
  const own = { ...structuredClone(dataset), partitions: dataset.partitions.map((_, i) => i % 4 ? 'train' as const : 'test' as const) }
  const again = await engine.run(own, { ...defaultPipeline('regression'), split: step(type, defaultParams(type)) })
  expect(again.refit.predictions.map(p => p.predicted)).toEqual(run.refit.predictions.map(p => p.predicted))
  expect(again.warnings).toEqual([...run.warnings!, expect.stringContaining('its 15 test rows join the training rows')])
})

it('keeps the target order and output selector of a multi-target native workflow', async () => {
  const fit = await run([{ model: operator(pls.type, { n_components: 1 }) }], {
    X: { data: rows.X, rows: 24, cols: 3 }, y: indices.map(i => [i + 2, i % 3]),
    target_names: ['protein', 'water'], task_type: 'regression',
  }, { save_artifacts: false })
  const { model } = await parseN4aFile(new File([Uint8Array.from(await exportCore(fit))], 'two.n4a'))
  expect(model.taskType).toBe('regression')
  expect(modelTargetNames(model)).toEqual(['protein', 'water'])
  const X = rows.X.slice(0, 12)
  const expected = await predict(fit, { data: X, rows: 4, cols: 3 })
  const replay = await engine.predict(model, X, 4, 3)
  expect(replay).toMatchObject({ cols: 2, rows: 4, targetNames: ['protein', 'water'], sampleIds: indices.slice(0, 4).map(i => 'sample.' + i) })
  expect(Array.from(replay.values)).toEqual(expected.y_pred.flat())
  const data = { X, nRows: 4, sourceIndices: indices.slice(0, 4), source: 'predicted_rows' as const }
  const { envelope } = await engine.explain({ model, rows: data, background: data, nFeatures: 3, outputIndex: 1, grouping: { kind: 'per_feature' } })
  expect(envelope.output).toMatchObject({ index: 1, label: 'water' })
  expect(envelope.prediction).toEqual(expected.y_pred)
})

describe('IO folder declarations', () => {
  const ii = indices.slice(0, 20)
  const csv = (name: string, lines: string[]) => ({ name, bytes: new TextEncoder().encode(lines.join('\n')) })
  const X = csv('Xcal.csv', ['a;b;c', ...ii.map(i => [i, i % 3, Math.sin(i)].join(';'))])
  const Y = (id: (i: number) => number) => csv('Ycal.csv', ['y', ...ii.map(i => String(id(i) ** 2 % 17 + 0.1))])

  it('groups scans even with a reserved repetition_id and reports the IO warning', async () => {
    const M = csv('Mcal.csv', ['sample_id;repetition_id', ...ii.map(i => [i >> 1, i % 2].join(';'))])
    const { dataset } = await ingestFiles([X, Y(i => i >> 1), M], 'folder')
    const result = await engine.run(structuredClone(dataset), base)
    expect(result.cv!.metrics.n).toBe(10)
    expect(result.cv!.metrics.rmse).toBeCloseTo(6.62819255, 7)
    expect(result.warnings?.join(' ')).toMatch(/repetition_id.*left out/)
  })

  it('reads supplied folds with a reserved group_id column', async () => {
    const M = csv('Mcal.csv', ['group_id;batch', ...ii.map(i => [i, i % 3].join(';'))])
    const folds = csv('folds.csv', ['fold_0,fold_1', ...ii.slice(0, 10).map(i => [i, i + 10].join(','))])
    const { dataset } = await ingestFiles([X, Y(i => i), M, folds], 'folder')
    const result = await engine.run(structuredClone(dataset), base)
    expect(result.folds).toHaveLength(2)
    expect(result.cv!.metrics.rmse).toBeCloseTo(16.87201149, 7)
    expect(result.warnings?.join(' ')).toMatch(/group_id.*left out/)
  })

  it('uses the two uploaded folds through worker transfer', async () => {
    const folds = csv('folds.csv', ['fold_0,fold_1', ...ii.slice(0, 10).map(i => [i, i + 10].join(','))])
    const files = [X, Y(i => i), folds]
    const { dataset, retained } = await ingestFiles(files, 'folder')
    const original = await openDataset(retained.spec, null, { files })
    expect((await recipeInput(await fileView(original), base)).data).toBe(original)
    const result = await engine.run(structuredClone(dataset), base)
    expect(result.folds.map(f => f.predictions.map(p => p.sampleId))).toEqual([dataset.sampleIds.slice(10), dataset.sampleIds.slice(0, 10)])
    expect(result.cv!.metrics.rmse).toBeCloseTo(16.87201149, 7)
  })

  it('groups scans as IO declares and permits clearing the repetition column', async () => {
    const M = csv('Mcal.csv', ['sample_id;batch', ...ii.map(i => [i >> 1, i % 3].join(';'))])
    const { dataset } = await ingestFiles([X, Y(i => i >> 1), M], 'folder')
    expect(dataset.repetition).toBe('sample_id')
    const result = await engine.run(structuredClone(dataset), base)
    expect(result.warnings?.join(' ')).toContain('sample_id')
    expect(result.cv!.metrics.n).toBe(10)
    expect(result.folds.flatMap(f => f.predictions.map(p => p.sampleId)).sort()).toEqual(ii.slice(0, 10).map(String))
    expect(result.cv!.metrics.rmse).toBeCloseTo(6.62819255, 7)
    const separate = await engine.run({ ...dataset, repetition: undefined }, base)
    expect(separate.cv!.metrics.n).toBe(20)
  })

  it('shows the declared fold numbers', async () => {
    const folds = [{ foldId: 8, valSampleIds: rows.sampleIds.slice(0, 4) }, { foldId: 3, valSampleIds: rows.sampleIds.slice(4, 20) }]
    const result = await engine.run({ ...rows, folds }, base)
    expect(result.folds.map(f => f.name)).toEqual(['Fold 8', 'Fold 3'])
  })
})
