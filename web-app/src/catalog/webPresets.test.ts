import { normalizeImportedPipeline } from '@/components/pipeline/_helpers'
import * as methods from '@/engine/wasm/methods/index.js'
import { buildPresetCardModel, getPresetPipeline } from 'nirs4all-ui/pipelines'
import { expect, it } from 'vitest'
import { n4mToken } from './native'
import { nodeByType } from './nodes'
import { PRESETS } from './presets'
import { browserPreset, buildWebPresets, operatorStep, unavailableReason, WEB_PRESETS, webPresetsFor } from './webPresets'
import { expandGeneratorVariants } from '@/engine/dagml'

const PLS = 'n4m:models.pls.pls_regression'
const PLS_DA = 'n4m:models.classification.pls_da'
const OPLS_DA = 'n4m:models.classification.opls_da'
const RIDGE = 'n4m:models.regularized.ridge'
const AOM = 'n4m:aom_pop.aom_pls'
const AOM_DA = 'n4m:aom_pop.aom_pls_da'
const CENTER = ['n4m:preprocessing.scaling.standard_scale', { with_std: false }]
const osc = (n_components: number) => ['n4m:preprocessing.orthogonalization.osc', { n_components }]

it('gives every preset model the values written in the recipe', () => {
  // [entry, model, model type, model params, fixed steps after the search, folds]
  expect(WEB_PRESETS.map(({ id, model, pipeline }) => {
    const search = pipeline.containers?.[0]
    const fixed = search?.mode === 'cartesian' ? search.branches.filter((branch) => branch.id.endsWith('-axis')).flatMap((branch) => branch.steps) : []
    return [id, model, pipeline.model!.type, pipeline.model!.params, fixed.map((step) => [step.type, step.params]), pipeline.cv]
  })).toEqual([
    ['simple_pls-regression-0', 'PLS-Sweep', PLS, {}, [], { folds: 5, seed: 42 }],
    ['simple_pls-classification-0', 'PLSDA-Sweep', PLS_DA, { n_components: 5 }, [], { folds: 5, seed: 42 }],
    ['fast_result-classification-0', 'AOM-PLS', AOM_DA, { n_components: 12 }, [], { folds: 3, seed: 42 }],
    ['complex_pls-regression-0', 'PLS-12', PLS, { n_components: 12, scale_x: false, scale_y: false }, [CENTER], { folds: 3, seed: 42 }],
    ['complex_pls-regression-1', 'PLS-Finetuned', PLS, { scale_x: false, scale_y: false }, [CENTER], { folds: 3, seed: 42 }],
    ['complex_pls-regression-2', 'Ridge-Finetuned', RIDGE, { scale_x: false }, [CENTER], { folds: 3, seed: 42 }],
    ['complex_pls-regression-3', 'AOM-PLS', AOM, { max_components: 12, center_x: true }, [], { folds: 3, seed: 42 }],
    ['complex_pls-classification-0', 'PLSDA-12', PLS_DA, { n_components: 12 }, [CENTER], { folds: 3, seed: 42 }],
    ['complex_pls-classification-1', 'PLSDA-Finetuned', PLS_DA, { n_components: 5 }, [CENTER], { folds: 3, seed: 42 }],
    ['complex_pls-classification-2', 'RidgeClassifier-Finetuned', RIDGE, { scale_x: false }, [CENTER], { folds: 3, seed: 42 }],
    ['complex_pls-classification-3', 'AOM-PLS', AOM_DA, { n_components: 12 }, [], { folds: 3, seed: 42 }],
    ['ultra_pls-regression-0', 'PLS-15', PLS, { n_components: 15, scale_x: false, scale_y: false }, [CENTER], { folds: 3, seed: 42 }],
    ['ultra_pls-regression-1', 'IKPLS', PLS, { n_components: 15 }, [CENTER], { folds: 3, seed: 42 }],
    ['ultra_pls-regression-2', 'Ridge-Finetuned', RIDGE, { scale_x: false }, [CENTER], { folds: 3, seed: 42 }],
    ['ultra_pls-regression-3', 'OPLS', PLS, { n_components: 15 }, [CENTER, osc(2)], { folds: 3, seed: 42 }],
    ['ultra_pls-classification-0', 'PLSDA-15', PLS_DA, { n_components: 15 }, [CENTER], { folds: 3, seed: 42 }],
    ['ultra_pls-classification-1', 'AOM-PLS', AOM_DA, { n_components: 15 }, [], { folds: 3, seed: 42 }],
    ['ultra_pls-classification-2', 'RidgeClassifier-Finetuned', RIDGE, { scale_x: false }, [CENTER], { folds: 3, seed: 42 }],
    ['ultra_pls-classification-3', 'OPLSDA', OPLS_DA, { n_components: 16, pls_components: 15 }, [CENTER], { folds: 3, seed: 42 }],
    ['ultra_slow-classification-0', 'PLSDA-Finetuned', PLS_DA, { n_components: 5 }, [CENTER], { folds: 3, seed: 42 }],
    ['ultra_slow-classification-1', 'RidgeClassifier-Finetuned', RIDGE, { scale_x: false }, [CENTER], { folds: 3, seed: 42 }],
    ['ultra_slow-classification-2', 'AOM-PLS-Finetuned', AOM_DA, {}, [], { folds: 3, seed: 42 }],
  ])
})

it('searches parameters that the browser model has', () => {
  for (const { id, model, pipeline } of WEB_PRESETS) {
    if (model.startsWith('RidgeClassifier')) {
      expect(pipeline.model!.finetune_params).toBeUndefined()
      expect(pipeline.model!.sweeps).toEqual({ alpha: { type: 'log_range', from: 1e-5, to: 1e4, count: 4 } })
    }
    const names = nodeByType(pipeline.model!.type)!.params.map((param) => param.name)
    const searched = Object.keys((pipeline.model!.finetune_params?.model_params ?? {}) as object)
    expect(names, id).toEqual(expect.arrayContaining(searched))
  }
})

it('keeps the written parameters of every preprocessing alternative', () => {
  for (const { presetId, task, pipeline } of WEB_PRESETS) {
    if (nodeByType(pipeline.model!.type)!.autonomous) continue
    const recipe = getPresetPipeline(PRESETS.find((preset) => preset.id === presetId)!, task) as { _or_?: unknown[]; _cartesian_?: { _or_: unknown[] }[] }[]
    const written = recipe.flatMap((item) => item._cartesian_?.flatMap((axis) => axis._or_) ?? item._or_ ?? []).filter((choice) => choice !== null)
      .map((choice) => typeof choice === 'string' ? { class: choice } : choice as { class: string; params?: unknown })
    const steps = pipeline.containers![0].branches.filter((branch) => !branch.id.endsWith('-axis')).flatMap((branch) => branch.steps)
    expect(steps.map((step) => step.params)).toEqual(written.map((choice) => choice.params ?? {}))
    expect(steps.map((step) => step.type.split('.').pop()!.replaceAll('_', ''))).toEqual(written.map((choice) => choice.class.split('.').pop()!.toLowerCase()))
  }
})

it('resolves an n4m.roles class only to the method its binding registers', () => {
  let resolved = 0
  for (const [name, Role] of Object.entries(methods)) {
    if (typeof Role !== 'function' || !(Role.prototype instanceof methods.NativeMethod)) continue
    const { methodId } = new (Role as new () => { methodId?: string })()
    const step = methodId && (operatorStep(`n4m.roles.${name}`, 'x', 'preprocessing') ?? operatorStep(`n4m.roles.${name}`, 'x', 'model'))
    if (!step) continue
    expect(step.type).toBe(n4mToken(methodId))
    resolved++
  }
  expect(resolved).toBeGreaterThan(50)
})

it('keeps the AOM classifiers and drops the AOM regressors for classification', () => {
  const models = buildWebPresets('test', 'AOM', '', 'classification', [
    { model: 'n4m.roles.AOMPLS' }, { model: 'n4m.roles.AOMPLSDA' }, { model: 'n4m.roles.AOMRidgeClassifier' },
  ]).map((preset) => preset.pipeline.model!.type)
  expect(models).toEqual(['n4m:aom_pop.aom_pls_da', 'n4m:aom_pop.aom_ridge_classifier'])
})

it('refuses classes, parameters and folds the browser does not have', () => {
  for (const name of ['lightgbm.LGBMRegressor', 'tabpfn.TabPFNRegressor', 'sklearn.ensemble._forest.RandomForestRegressor']) expect(operatorStep(name, 'x', 'model')).toBeNull()
  expect(operatorStep({ class: 'n4m.roles.SNV', params: { unknown: 1 } }, 'x', 'preprocessing')).toBeNull()
  expect(buildWebPresets('test', 'SPXY', '', 'regression', [
    { class: 'n4m.roles.SPXYFold', params: { n_splits: 3 } }, { model: 'n4m.roles.PLSRegression' },
  ])).toEqual([])
})

it('preserves Cartesian multi-step alternatives as complete subchains', () => {
  const snv = 'n4m.roles.SNV'
  const msc = 'n4m.roles.MSC'
  const sg = 'n4m.roles.SavitzkyGolay'
  const presets = buildWebPresets('test', 'Subchains', '', 'regression', [
    { _cartesian_: [{ _or_: [[snv, sg], msc] }, { _or_: [null, snv] }] },
    { model: 'sklearn.cross_decomposition._pls.PLSRegression' },
  ])
  const variants = expandGeneratorVariants(presets[0].pipeline)
  expect(variants.map((v) => v.dsl.steps.map((s) => s.type))).toEqual([
    ['n4m:preprocessing.scatter.snv', 'n4m:preprocessing.derivatives.savitzky_golay'],
    ['n4m:preprocessing.scatter.snv', 'n4m:preprocessing.derivatives.savitzky_golay', 'n4m:preprocessing.scatter.snv'],
    ['n4m:preprocessing.scatter.msc'],
    ['n4m:preprocessing.scatter.msc', 'n4m:preprocessing.scatter.snv'],
  ])
})


it('executes a sampled Cartesian subchain even when count selects one alternative', () => {
  const snv = 'n4m.roles.SNV'
  const msc = 'n4m.roles.MSC'
  const presets = buildWebPresets('one', 'One subchain', '', 'regression', [
    { _cartesian_: [{ _or_: [[snv, msc], [msc, snv]] }], count: 1 },
    { model: 'sklearn.cross_decomposition._pls.PLSRegression' },
  ])
  const [variant] = expandGeneratorVariants(presets[0].pipeline)
  expect(variant.dsl.steps).toHaveLength(2)
  expect(variant.dsl.containers).toBeUndefined()
})

it('names the presets the browser cannot run and says why', () => {
  const reasons = (task: 'regression' | 'classification') => Object.fromEntries(PRESETS
    .filter((preset) => !WEB_PRESETS.some((entry) => entry.presetId === preset.id && entry.task === task))
    .map((preset) => [preset.id, unavailableReason(preset, task)]))
  const spxy = 'it uses SPXY folds, which the browser does not have'
  expect(reasons('regression')).toMatchObject({ fast_result: spxy, ultra_slow: spxy })
  expect(reasons('regression').simple_trees_boosting).toMatch(/^its models do not run in the browser \(LightGBM-Sweep, /)
  expect(Object.keys(reasons('classification'))).toEqual(['simple_trees_boosting', 'complex_trees', 'nonlinear_exploration', 'ultra_trees', 'deep_nonlinear_exploration'])
})

it('counts the models of the shown task on the gallery card', () => {
  for (const { presetId, task } of WEB_PRESETS) {
    const preset = PRESETS.find((candidate) => candidate.id === presetId)!
    expect(buildPresetCardModel(browserPreset(preset, task)).stats.models, `${presetId} ${task}`)
      .toBe(WEB_PRESETS.filter((entry) => entry.presetId === presetId && entry.task === task).length)
  }
})

it('reopens every gallery entry without changing its pipeline', () => {
  for (const { id, pipeline } of WEB_PRESETS) {
    expect(normalizeImportedPipeline(JSON.parse(JSON.stringify(pipeline))), id).toEqual(pipeline)
  }
})

it('keeps the card counts and actions aligned for repeated classification scans', () => {
  const entries = webPresetsFor('multiclass', true)
  expect(entries).toEqual(webPresetsFor('multiclass').filter(entry => entry.pipeline.model!.type !== RIDGE))
  expect(entries).toHaveLength(10)
  for (const preset of PRESETS.filter(preset => entries.some(entry => entry.presetId === preset.id))) {
    const card = buildPresetCardModel(browserPreset(preset, 'classification', true))
    expect(card.stats.models).toBe(entries.filter(entry => entry.presetId === preset.id).length)
  }
  expect(webPresetsFor('regression', true)).toEqual(webPresetsFor('regression'))
})
