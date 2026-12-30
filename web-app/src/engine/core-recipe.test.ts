import { dataset as openDataset } from 'nirs4all'
import { expect, it } from 'vitest'
import { defaultPipeline } from '@/catalog/build'
import { loadSampleDataset } from '@/data/samples'
import { fileView, ingestFiles } from '@/data/wasm-io'
import { recipeInput } from './core-recipe'
import { MainEngine } from './main-engine'
import { runOwnerPreview } from './owner-preview'
import type { MaterializedDataset, PipelineDSL } from './types'

const engine = new MainEngine({ mainThread: false })
const ii = Array.from({ length: 20 }, (_, i) => i)
const csv = (name: string, lines: string[]) => ({ name, bytes: new TextEncoder().encode(lines.join('\n')) })
const X = csv('Xcal.csv', ['a;b;c', ...ii.map(i => [i, i % 3, Math.sin(i)].join(';'))])
const Y = csv('Ycal.csv', ['y', ...ii.map(i => String((i >> 1) ** 2 % 17 + 0.1))])
const metadata = (headers: string) => csv('Mcal.csv', [headers, ...ii.map(i => [i >> 2, i >> 1].join(';'))])
const both = metadata('Group_ID;sample_id')
const recipe: PipelineDSL = {
  name: 'groups', steps: [], cv: { folds: 2, seed: 0, strategy: 'group' },
  model: { id: 'ridge', type: 'n4m:models.regularized.ridge', params: { alpha: 0.1 },
    sweeps: { alpha: { type: 'or', choices: [0.1, 10, 1000] } } },
}

function preview(ds: MaterializedDataset, pipeline: PipelineDSL) {
  return runOwnerPreview({
    type: 'preview', id: 'a', datasetKey: 'b', ds, options: { folds: pipeline.cv, pipeline },
    request: { id: 'a', datasetId: 'b', steps: [], cursorStepId: null,
      needs: { projection: null, components: 4, loadings: false, outliers: false, folds: true, repetitions: null } },
  }, new AbortController().signal)
}

// Python nirs4all.run on these CSV files, GroupKFold(2), seed 0. The chart
// shows all validation scans. Scores use the mean prediction for each sample.
const grouped = [[0, 1, 2, 3, 8, 9, 10, 11, 16, 17, 18, 19], [4, 5, 6, 7, 12, 13, 14, 15]]
async function check(ds: MaterializedDataset, folds: number[][], score: number, alpha = 10, pipeline = recipe) {
  for (const fromFile of ds.originIds ? [false] : [true, false]) {
    const input = structuredClone(fromFile ? ds : { ...ds, fileInput: undefined })
    // Equal scans are units: the ranking and the scores count samples.
    expect((await recipeInput(input, pipeline)).fromFile).toBe(fromFile && !ds.repetition)
    const view = await preview(input, pipeline)
    expect(view.folds?.folds.map(f => f.test)).toEqual(folds)
    const run = await engine.run(input, pipeline)
    const scored = ds.repetition ? folds.map(rows => rows.filter(i => i % 2 === 0)) : folds
    expect(run.folds.map(f => f.predictions.map(p => p.sourceIndex))).toEqual(scored)
    if (ds.taskType === 'regression') {
      expect(run.cv!.metrics.rmse).toBeCloseTo(score, 9)
      expect(run.model.dsl.model!.params.alpha).toBe(alpha)
    } else expect(run.cv!.metrics.accuracy).toBe(score)
  }
}

it.each(['group_id', 'Group_ID', 'GROUP_ID'])('declares %s with its original spelling, without repetitions', async name => {
  const { dataset, retained } = await ingestFiles([X, Y, metadata(name + ';batch')], 'upload')
  expect(dataset.identity?.groupColumn).toBe(name)
  expect(dataset.groupIds).toEqual(ii.map(i => String(i >> 2)))
  const restored = await fileView(await openDataset(retained.record as string, null, retained.options))
  expect(restored.groupIds).toEqual(dataset.groupIds)
  await check(dataset, grouped, 5.535039249670379)
})

it('keeps groups of repeated scans intact in grouped and automatic CV', async () => {
  const { dataset } = await ingestFiles([X, Y, both], 'upload')
  await check(dataset, grouped, 5.500742399000028)
  await check(dataset, grouped, 5.500742399000028, 10, { ...recipe, cv: { folds: 2, seed: 0 } })
  const search = await engine.run(structuredClone(dataset), { ...recipe, cv: undefined })
  expect(search.cv!.metrics.rmse).toBeCloseTo(5.500742399, 9)
})

it('honours the group column chosen through IO', async () => {
  const files = [X, Y, metadata('plot;batch')]
  const { dataset, retained } = await ingestFiles(files, 'upload')
  expect(dataset.groupIds).toBeUndefined()
  const view = await fileView(await openDataset(retained.spec, null, { files, groups: 'plot' }))
  expect(view.identity?.groupColumn).toBe('plot')
  await check(view, grouped, 5.535039249670379)
})

it.each([
  { named: false, first: [2, 6, 10, 14, 18], score: 4.12817701532409 },
  { named: true, first: [2, 6, 8, 12, 16], score: 3.98478122634725 },
])('keeps the repetition labels for GroupKFold ties (named=$named)', async ({ named, first, score }) => {
  const M = csv('Mcal.csv', ['sample_id;batch', ...ii.map(i => [named ? 'S' + (i >> 1) * 3 : i >> 1, i >> 2].join(';'))])
  const { dataset } = await ingestFiles([X, Y, M], 'upload')
  const rows = first.flatMap(i => [i, i + 1])
  await check(dataset, [rows, ii.filter(i => !rows.includes(i))], score, 0.1)
})

it('keeps the same calibration folds when the page displays the test partition first', async () => {
  const test = [20, 21, 22, 23]
  const { dataset } = await ingestFiles([X, Y, both,
    csv('Xtest.csv', ['a;b;c', ...test.map(i => [i, i % 3, Math.sin(i)].join(';'))]),
    csv('Ytest.csv', ['y', ...test.map(i => String((i >> 1) ** 2 % 17 + 0.1))]),
    csv('Mtest.csv', ['Group_ID;sample_id', ...test.map(i => [i >> 2, i >> 1].join(';'))]),
  ], 'upload')
  expect(dataset.groupIds?.slice(0, 4)).toEqual(['5', '5', '5', '5'])
  await check(dataset, grouped.map(rows => rows.map(i => i + 4)), 5.500742399000028)
})

it('uses supplied folds, and warns when they split a group', async () => {
  const upload = (n: number) => ingestFiles([X, Y, both, csv('folds.csv', ['fold_0,fold_1',
    ...ii.slice(0, n).map(i => [i, ii[i + n]].join(','))])], 'upload')
  await check((await upload(12)).dataset, [ii.slice(12), ii.slice(0, 12)], 4.557587870201971)
  const { dataset } = await upload(10)
  await check(dataset, [ii.slice(10), ii.slice(0, 10)], 5.432240962129741)
  expect((await engine.run(dataset, recipe)).warnings?.join()).toContain('1 of 5 groups')
})

it('uses uploaded copies for training only', async () => {
  const M = csv('Mcal.csv', ['Group_ID;origin_id;augmented', ...ii.map(i => [i >> 2, i % 2 ? 'train#' + (i - 1) : '', i % 2].join(';'))])
  const { dataset } = await ingestFiles([X, Y, M], 'upload')
  await check(dataset, grouped.map(rows => rows.filter(i => i % 2 === 0)), 5.373151502832673)
})

it('scores classes on the same groups', async () => {
  const labels = csv('Ycal.csv', ['y', ...ii.map(i => (i >> 1) % 2 ? 'oak' : 'fir')])
  const { dataset } = await ingestFiles([X, labels, both], 'upload')
  await check(dataset, grouped, 0.6, 10, { ...recipe,
    model: { id: 'cl', type: 'n4m:models.classification.pls_logistic', params: { n_components: 1 } } })
})

it.each([false, true])('ranks classes by sample, with an unused target=%s', async unused => {
  const label = (i: number) => 'c' + '0001101001'[i >> 1]
  const Y = csv('Ycal.csv', unused ? ['y;z', ...ii.map(i => label(i) + ';' + (i + 0.42))] : ['y', ...ii.map(label)])
  const { dataset } = await ingestFiles([X, Y, both], 'upload')
  const run = await engine.run(dataset, { ...recipe, model: { id: 'cl', type: 'n4m:models.classification.pls_logistic',
    params: { n_components: 1 }, sweeps: { n_components: { type: 'or', choices: [1, 2] } } } })
  const best = Math.max(...run.variants!.map(v => v.metrics.balanced_accuracy!))
  expect(run.cv!.metrics.balanced_accuracy).toBe(best)
  expect(best).toBe(0.5)
  if (!unused) expect(run.warnings?.join()).toContain('IO identified "sample_id"')
})

it('obeys sample folds with a warning and refuses missing group labels', async () => {
  const { dataset } = await ingestFiles([X, Y, both], 'upload')
  const samples: PipelineDSL = { ...recipe, cv: { folds: 2, seed: 0, strategy: 'sample' } }
  const run = await engine.run(structuredClone(dataset), samples)
  expect(run.cv!.metrics.rmse).toBeCloseTo(4.12817701532409, 9)
  expect(run.warnings?.join()).toContain('the 5 declared groups are not used')
  const M = csv('Mcal.csv', ['Group_ID;sample_id', ...ii.map(i => [i < 2 ? '' : i >> 2, i >> 1].join(';'))])
  await expect(engine.run((await ingestFiles([X, Y, M], 'upload')).dataset, recipe)).rejects.toThrow(/Fill in the group/)
})

it('keeps the two Meat scans together in every fit and scores each specimen once', async () => {
  const ds = structuredClone(await loadSampleDataset('meat'))
  expect(ds.repetition).toBe('sample_id')
  const labels = ds.metadata!.find(column => column.name === 'sample_id')!.values.map(String)
  const scans = ds.metadata!.find(column => column.name === 'scan_id')!.values.map(String)
  expect(scans).toHaveLength(120)
  expect(new Set(scans).size).toBe(120)
  expect(scans.every(id => /^O[0-9]{3}$/.test(id))).toBe(true)
  expect(labels.every(id => /^S[0-9]{3}$/.test(id))).toBe(true)
  const specimens = (partition: string) => new Set(labels.filter((_, i) => ds.partitions[i] === partition))
  const train = specimens('train'), test = specimens('test')
  expect(train.size).toBe(30)
  expect(test.size).toBe(30)
  expect(new Set(labels).size).toBe(60)
  for (const id of new Set(labels)) expect(labels.filter(label => label === id)).toHaveLength(2)

  const run = await new MainEngine({ profile: 'strict-wasm', mainThread: false }).run(ds, defaultPipeline(ds.taskType, ds))
  expect(run.folds).toHaveLength(5)
  for (const [node, ids] of [[run.cv!, train], [run.refit, test]] as const) {
    expect(node.scoreContext).toMatchObject({ unit: 'sample', nPhysicalSamples: 30, nObservations: 60 })
    expect(node.predictions.map(row => row.sampleId).sort()).toEqual([...ids].sort())
  }
  expect(run.folds.flatMap(fold => fold.predictions.map(row => row.sampleId)).sort()).toEqual([...train].sort())
  // Compare the actual Core fit scopes with each fold's validation specimens.
  const pkg = JSON.parse((run.model.state as { core: string }).core).package
  const fits = pkg.training_influence.entries.filter((entry: { kind: string }) => entry.kind === 'model_fit')
  expect(fits).toHaveLength(run.folds.length + 1)
  for (const [index, fold] of [...run.folds, run.refit].entries()) {
    const validation = new Set(fold.predictions.map(row => row.sampleId))
    const expected = labels.flatMap((id, i) => train.has(id) && !validation.has(id) ? ['s' + i] : [])
    expect([...fits[index].physical_sample_ids].sort()).toEqual(expected.sort())
  }
})
