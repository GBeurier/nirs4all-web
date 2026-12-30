import { cartesianCombinations } from '@/engine/dagml'
import { getPresetPipeline, type PipelinePreset, type PipelinePresetVariantId } from 'nirs4all-ui/pipelines'
import { PRESETS } from './presets'
import { ALL_NODES, modelsForTask, nodeByType } from './nodes'
import type { ContainerNode, PipelineDSL, PipelineStep, TaskType } from '@/engine/types'

// The Studio presets as ready-to-run browser pipelines: the same preprocessing
// search, CV and models, with every model the browser cannot run removed. The Web
// engine runs one model per pipeline, so a Studio preset yields one entry per
// browser-compatible model. The Studio `_cartesian_` / `_or_` searches map onto the
// Web Cartesian / OR generator nodes.
export interface WebPreset {
  id: string
  /** the Studio preset it comes from, and the model it keeps */
  presetId: string
  model: string
  name: string
  description: string
  task: 'regression' | 'classification'
  pipeline: PipelineDSL
}

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj | null => (v !== null && typeof v === 'object' && !Array.isArray(v) ? v as Obj : null)

// `n4m.roles` names each class after its catalog method (SavitzkyGolay runs
// preprocessing.derivatives.savitzky_golay), so the native nodes resolve them.
const ROLES = new Map(ALL_NODES.filter((node) => node.native)
  .map((node) => [`n4m.roles.${node.id.split('.').pop()!.replaceAll('_', '')}`.toLowerCase(), node]))

const PLS = 'n4m:models.pls.pls_regression'
const RIDGE = 'n4m:models.regularized.ridge'
// The other classes of the presets. scikit-learn Ridge never scales X; n4m does by default.
const CLASSES: Record<string, { type: string; defaults?: Obj; rename?: Record<string, string[]> }> = {
  'sklearn.preprocessing._data.StandardScaler': { type: 'n4m:preprocessing.scaling.standard_scale' },
  'sklearn.cross_decomposition._pls.PLSRegression': { type: PLS, rename: { scale: ['scale_x', 'scale_y'] } },
  'sklearn.linear_model._ridge.Ridge': { type: RIDGE, defaults: { scale_x: false } },
  'sklearn.linear_model._ridge.RidgeClassifier': { type: RIDGE, defaults: { scale_x: false } },
}

// The presets center X before Ridge, so `fit_intercept` is the centering of y.
// The solvers of scikit-learn give the same coefficients.
function searchOf(tune: Obj, type: string): Obj {
  if (type !== RIDGE) return tune
  const { fit_intercept, solver: _, ...params } = obj(tune.model_params) ?? {}
  return { ...tune, model_params: { ...params, ...(fit_intercept !== undefined && { center_y: fit_intercept }) } }
}

/** The browser step of a recipe class; null when the class or one of its parameters has no browser equivalent. */
export function operatorStep(value: unknown, id: string, category: 'preprocessing' | 'model'): PipelineStep | null {
  const item = typeof value === 'string' ? { class: value } : obj(value)
  if (typeof item?.class !== 'string' || Object.keys(item).some((key) => key !== 'class' && key !== 'params')) return null
  if (item.params !== undefined && !obj(item.params)) return null
  const other = CLASSES[item.class]
  const node = ROLES.get(item.class.toLowerCase()) ?? nodeByType(other?.type ?? '')
  if (node?.category !== category) return null
  const params: Obj = { ...other?.defaults }
  for (const [name, param] of Object.entries(obj(item.params) ?? {})) {
    for (const target of other?.rename?.[name] ?? [name]) params[target] = param
  }
  if (Object.keys(params).some((name) => !node.params.some((param) => param.name === name))) return null
  return { id, type: node.type, params }
}

function modelStep(item: Obj, id: string): PipelineStep | null {
  const model = typeof item.model === 'string' ? { class: item.model } : obj(item.model)
  return operatorStep({ ...model, params: { ...obj(model?.params), ...obj(item.params) } }, id, 'model')
}

/** One OR axis → its alternatives (null = no step). */
function alternatives(axis: unknown, id: string): PipelineStep[][] | null {
  const or = obj(axis)?._or_
  if (!Array.isArray(or)) return null
  const out: PipelineStep[][] = []
  for (const [i, choice] of or.entries()) {
    if (choice === null) { out.push([]); continue }
    const chain = (Array.isArray(choice) ? choice : [choice]).map((value, j) => operatorStep(value, `${id}-${i}-${j}`, 'preprocessing'))
    if (chain.some((step) => !step)) return null
    out.push(chain as PipelineStep[])
  }
  return out
}

export function buildWebPresets(presetId: string, presetName: string, description: string, task: PipelinePresetVariantId, recipe: unknown[]): WebPreset[] {
  let search: ContainerNode | null = null
  const trailing: PipelineStep[] = []
  let cv: PipelineDSL['cv']
  const models: { name: string; step: PipelineStep; before: PipelineStep[] }[] = []
  for (const [index, value] of recipe.entries()) {
    const item = obj(value)
    const id = `${presetId}-${task}-${index}`
    if (item && Array.isArray(item._cartesian_)) {
      const axes = item._cartesian_.map((axis, a) => alternatives(axis, `${id}-${a}`))
      if (axes.some((axis) => !axis)) return []
      const choices = axes as PipelineStep[][][]
      if (choices.some((axis) => axis.some((chain) => chain.length > 1))) {
        // The editor's Cartesian axes contain single steps. Represent subchains
        // as complete OR alternatives so editing and execution preserve them.
        const combinations = cartesianCombinations(choices, typeof item.count === 'number' ? item.count : undefined)
        search = { id: `${id}-or`, container: 'generator', mode: 'or',
          branches: combinations.map((steps, b) => ({ id: `${id}-alt${b}`, steps })) }
      } else {
        search = { id: `${id}-cartesian`, container: 'generator', mode: 'cartesian',
          branches: choices.map((axis, a) => ({ id: `${id}-axis${a}`, steps: axis.flat(), optional: axis.some((alt) => alt.length === 0) })),
          ...(typeof item.count === 'number' ? { count: item.count } : {}) }
      }
    } else if (item && Array.isArray(item._or_)) {
      const alts = alternatives(item, id)
      if (!alts) return []
      search = { id: `${id}-or`, container: 'generator', mode: 'or', branches: alts.map((steps, b) => ({ id: `${id}-alt${b}`, steps })) }
    } else if (item?.model !== undefined) {
      const step = modelStep(item, `${id}-model`)
      const node = nodeByType(step?.type ?? '')
      if (!step || (task === 'classification' && node?.autonomous && node.native?.role !== 'classifier')) continue
      const tune = obj(item.finetune_params)
      if (Array.isArray(item._range_) && typeof item.param === 'string') {
        const [from, to, s] = item._range_ as number[]
        step.sweeps = { [item.param]: { type: 'range', from, to, step: s ?? 1 } }
      } else if (tune && task === 'classification' && node?.native?.role === 'regressor') {
        // A regressor used for classes runs outside Core, with a grid in place of the trials.
        const alpha = obj(tune.model_params)?.alpha
        if (!Array.isArray(alpha)) continue
        step.sweeps = { alpha: { type: 'log_range', from: Number(alpha[1]), to: Number(alpha[2]), count: 4 } }
      } else if (tune) step.finetune_params = searchOf(tune, step.type)
      // Steps written after a model apply only to the models that follow them.
      models.push({ name: typeof item.name === 'string' ? item.name : step.type, step, before: [...trailing] })
    } else if (typeof item?.class === 'string' && item.class.startsWith('sklearn.model_selection.')) {
      const params = obj(item.params) ?? {}
      cv = { folds: Number(params.n_splits ?? 5), seed: Number(params.random_state ?? 42) }
    } else {
      // Includes n4m.roles.SPXYFold: the browser CV has no SPXY folds, and random folds are another protocol.
      const step = operatorStep(value, id, 'preprocessing')
      if (!step) return []
      trailing.push(step)
    }
  }
  return models.map(({ name, step, before }, m) => {
    const autonomous = !!nodeByType(step.type)?.autonomous
    const pipeline: PipelineDSL = { name: `${presetName} · ${name}`, steps: [], model: step, cv }
    if (!autonomous) {
      if (!search) pipeline.steps = before
      else if (search.mode === 'cartesian') {
        // Studio runs the trailing steps (e.g. centering) after the search: one fixed axis each.
        pipeline.containers = [{ ...search, branches: [...search.branches, ...before.map((s) => ({ id: `${s.id}-axis`, steps: [s] }))] }]
      } else {
        pipeline.containers = [{ ...search, branches: search.branches.map((b) => ({ ...b, steps: [...b.steps, ...before] })) }]
      }
    }
    return { id: `${presetId}-${task}-${m}`, presetId, model: name, name: pipeline.name, description, task, pipeline }
  })
}

/** The Studio preset as shown in the browser gallery: one task, impossible models removed. */
export function browserPreset(preset: PipelinePreset, task: PipelinePresetVariantId, repeated = false): PipelinePreset {
  const available = modelsForTask(task === 'classification' ? 'multiclass' : 'regression', repeated)
  const pipeline = getPresetPipeline(preset, task).filter((value) => {
    const item = obj(value)
    if (item?.model === undefined) return true
    const step = modelStep(item, '')
    return available.some(node => node.type === step?.type)
  })
  return { ...preset, default_variant: task, available_variants: [task], variants: { [task]: { ...preset.variants?.[task], pipeline } } } as PipelinePreset
}

/** Why a preset has no browser entry for this task. */
export function unavailableReason(preset: PipelinePreset, task: PipelinePresetVariantId): string {
  const models = getPresetPipeline(preset, task).map(obj).filter((item): item is Obj => item?.model !== undefined)
  return models.some((item, m) => modelStep(item, `${m}`))
    ? 'it uses SPXY folds, which the browser does not have'
    : `its models do not run in the browser (${models.map((item) => item.name).join(', ')})`
}

export const WEB_PRESETS: WebPreset[] = PRESETS.flatMap((preset) =>
  (preset.available_variants ?? []).flatMap((task) => buildWebPresets(preset.id, preset.name, preset.description, task, getPresetPipeline(preset, task))))

export function webPresetsFor(task: TaskType, repeated = false): WebPreset[] {
  const available = modelsForTask(task, repeated)
  return WEB_PRESETS.filter(preset => (preset.task === 'regression') === (task === 'regression')
    && available.some(node => node.type === preset.pipeline.model?.type))
}
