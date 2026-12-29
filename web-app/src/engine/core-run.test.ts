import { describe, expect, it } from 'vitest'
import { load_model, predict, results } from 'nirs4all'
import { exportN4aContainer, parseN4aFile } from '@/lib/n4a'
import { usesCoreCV } from './core-recipe'
import { isCoreModel } from './core-run'
import { MainEngine } from './main-engine'
import type { MaterializedDataset, PipelineDSL, PipelineStep } from './types'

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

  it('decodes physical classes separately from the scan-level labels and probabilities', async () => {
    const yRaw = Float64Array.from(indices, i => i % 4 < 2 ? 2 : 10)
    const ds: MaterializedDataset = { ...rows, yRaw, classes: Array.from(yRaw, String),
      y: Float64Array.from(yRaw, v => v === 10 ? 0 : 1), taskType: 'binary',
      sampleIds: indices.map(i => 'pair-' + (i >> 1)) }
    const run = await engine.run(ds, { ...base, model: step('n4m:models.classification.pls_logistic', { n_components: 1 }) })
    const samples = run.cv!.predictions
    expect(samples).toHaveLength(10)
    expect(run.cv!.metrics.accuracy).toBe(samples.filter(p => p.actualLabel === p.predictedLabel).length / 10)
    const heldout = run.rawObservationPredictions!.heldout
    const replay = await engine.predict(run.model, rows.X.slice(60), 4, 3)
    expect(heldout.labels).toEqual(replay.labels)
    expect(heldout.probabilities).toEqual(replay.probabilities)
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
  const cases: [string, Partial<PipelineDSL>, number][] = [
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
    if (count > 1) expect(run.variants!.filter(v => v.selected)).toHaveLength(1)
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
  it('uses Core for unequal counts only when the model takes weights', async () => {
    const ids = indices.map(i => 'unit-' + (i >> 1))
    ids[0] = 'single'
    const ds = { ...rows, sampleIds: ids, y: Float64Array.from(indices, i => i >> 1) }
    expect(usesCoreCV(ds, base)).toBe(false)
    const weighted = { ...base, model: step('n4m:models.regularized.weighted_pls', { n_components: 1 }) }
    expect(usesCoreCV(ds, weighted)).toBe(true)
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
