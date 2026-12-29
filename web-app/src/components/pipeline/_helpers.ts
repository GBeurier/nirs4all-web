import * as Icons from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { MAIN_CHAIN_CATEGORIES, nodeByType, staleStep } from '@/catalog/nodes'
import type { ContainerNode, ContainerType, GeneratorMode, PipelineDSL, PipelineStep } from '@/engine/types'

// Drag-and-drop payload keys (native HTML5 DnD — no extra dependency).
/** dataTransfer key carrying a catalog node `type` dragged from the palette. */
export const DND_NEW_NODE = 'application/x-n4a-node'
/** dataTransfer key carrying a canvas step index being reordered. */
export const DND_REORDER = 'application/x-n4a-reorder'

/** Resolve a lucide-react icon by its catalog name, with a sane fallback. */
export function iconByName(name: string | undefined): LucideIcon {
  if (name) {
    const registry = Icons as unknown as Record<string, LucideIcon>
    const found = registry[name]
    if (found) return found
  }
  return Icons.Circle
}

let stepCounter = 0
/** Mint a unique, stable-per-session step instance id. */
export function newStepId(type: string): string {
  stepCounter += 1
  return `${type.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}-${stepCounter}`
}

let branchCounter = 0
/** Mint a branch id that's a valid dag-ml branch id token ([A-Za-z0-9_-]). */
export function newBranchId(): string {
  branchCounter += 1
  return `branch-${Date.now().toString(36)}-${branchCounter}`
}

let containerCounter = 0
/** Mint a unique structural-container instance id. */
export function newContainerId(): string {
  containerCounter += 1
  return `dag-${Date.now().toString(36)}-${containerCounter}`
}

/** A fresh container of the given kind, pre-seeded with 2 empty branches (the
 *  minimum for a feature fusion / a meaningful OR generator). */
export function newContainer(container: ContainerType, mode?: GeneratorMode): ContainerNode {
  return {
    id: newContainerId(),
    container,
    mode: container === 'generator' ? (mode ?? 'or') : undefined,
    output: container === 'merge' ? 'features' : undefined,
    branches: [
      { id: newBranchId(), steps: [] },
      { id: newBranchId(), steps: [] },
    ],
  }
}

export function isAutonomousPipeline(dsl: PipelineDSL): boolean {
  return !!dsl.model && !!nodeByType(dsl.model.type)?.autonomous
}

/** Autonomous models (AOM/POP) screen preprocessing internally. Keep split/CV
 *  and model params, but remove external preprocessing and feature-fusion DAG
 *  state that would otherwise be misleading in the editor. */
export function sanitizeAutonomousPipeline(dsl: PipelineDSL): PipelineDSL {
  if (!isAutonomousPipeline(dsl)) return dsl
  return {
    ...dsl,
    steps: [],
    containers: undefined,
  }
}

type Fields = Record<string, unknown>

function invalid(path: string, reason: string): never {
  throw new Error(`${path} ${reason}.`)
}

function record(value: unknown, path: string, keys?: string[]): Fields {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid(path, 'must be an object')
  if (keys) {
    for (const key of Object.keys(value)) {
      if (!keys.includes(key)) invalid(`${path}.${key}`, 'is not supported')
    }
  }
  return value as Fields
}

function list(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) invalid(path, 'must be an array')
  return value
}

function oneOf(value: unknown, path: string, choices: string[]) {
  if (typeof value !== 'string' || !choices.includes(value)) invalid(path, `must be one of ${choices.join(', ')}`)
}

function positiveInteger(value: unknown, path: string) {
  if (!Number.isSafeInteger(value) || Number(value) < 1) invalid(path, 'must be a positive integer')
}

function checkSweep(value: unknown, path: string) {
  const s = record(value, path, ['type', 'from', 'to', 'step', 'count', 'choices'])
  oneOf(s.type, path + '.type', ['range', 'log_range', 'or'])
  for (const key of ['from', 'to']) {
    if ((s.type !== 'or' || s[key] !== undefined) && !Number.isFinite(s[key])) invalid(path + '.' + key, 'must be a number')
  }
  if (s.step !== undefined && (!Number.isFinite(s.step) || s.step === 0)) invalid(path + '.step', 'must be a nonzero number')
  if (s.count !== undefined) {
    if (s.type !== 'log_range') invalid(path + '.count', `does not apply to the type "${s.type}"`)
    positiveInteger(s.count, path + '.count')
  }
  if (s.type === 'or' || s.choices !== undefined) {
    const choices = list(s.choices, path + '.choices')
    if (!choices.length || choices.some(v => !['number', 'boolean', 'string'].includes(typeof v))) {
      invalid(path + '.choices', 'needs a list of numbers, booleans or strings')
    }
  }
}

function checkStep(value: unknown, path: string, categories: readonly string[]) {
  const step = record(value, path, ['id', 'type', 'params', 'sweeps', 'variants', 'finetune_params'])
  function operator(item: Fields, at: string) {
    const def = typeof item.type === 'string' && nodeByType(item.type)
    if (!def || !categories.includes(def.category)) invalid(at + '.type', `cannot use "${item.type}" here`)
    record(item.params, at + '.params')
  }
  operator(step, path)
  if (typeof step.id !== 'string') invalid(path + '.id', 'must be a string')
  if (step.finetune_params !== undefined) record(step.finetune_params, path + '.finetune_params')
  if (step.sweeps !== undefined) {
    for (const [name, sweep] of Object.entries(record(step.sweeps, path + '.sweeps'))) checkSweep(sweep, path + '.sweeps.' + name)
  }
  if (step.variants !== undefined) {
    list(step.variants, path + '.variants').forEach((raw, i) => {
      const at = `${path}.variants[${i}]`
      const variant = record(raw, at, ['type', 'params', 'label'])
      operator(variant, at)
      if (typeof variant.label !== 'string') invalid(at + '.label', 'must be a string')
    })
  }
}

function checkContainer(value: unknown, path: string) {
  const c = record(value, path, ['id', 'container', 'branches', 'mode', 'output', 'count'])
  if (typeof c.id !== 'string') invalid(path + '.id', 'must be a string')
  oneOf(c.container, path + '.container', ['branch', 'concat_transform', 'merge', 'generator'])
  if (c.mode !== undefined) oneOf(c.mode, path + '.mode', ['or', 'cartesian'])
  if (c.output !== undefined) oneOf(c.output, path + '.output', ['features', 'predictions'])
  if (c.count !== undefined) positiveInteger(c.count, path + '.count')
  const branches = list(c.branches, path + '.branches')
  // An exported search result can contain just the chosen alternative.
  const minimum = c.container === 'generator' ? 1 : 2
  if (branches.length < minimum) invalid(path + '.branches', `needs at least ${minimum} entries`)
  branches.forEach((value, i) => {
    const at = `${path}.branches[${i}]`
    const branch = record(value, at, ['id', 'steps', 'optional'])
    if (typeof branch.id !== 'string') invalid(at + '.id', 'must be a string')
    if (branch.optional !== undefined && typeof branch.optional !== 'boolean') invalid(at + '.optional', 'must be a boolean')
    list(branch.steps, at + '.steps').forEach((step, j) => checkStep(step, `${at}.steps[${j}]`, ['preprocessing', 'model']))
  })
}

const repositoryClasses = new Map([
  ['nirs4all.operators.transforms.StandardNormalVariate', 'n4m:preprocessing.scatter.snv'],
  ['nirs4all.operators.transforms.SavitzkyGolay', 'n4m:preprocessing.derivatives.savitzky_golay'],
  ['sklearn.cross_decomposition.PLSRegression', 'n4m:models.pls.pls_regression'],
])

function repositoryBestPipelineToDsl(value: Fields): Fields {
  const handoff = record(value.repository_handoff, 'repository_handoff')
  const { pipeline, name, ...settings } = record(handoff.reopened_recipe, 'reopened_recipe',
    ['pipeline', 'name', 'split', 'containers', 'cv', 'generation', 'finetune_params'])
  if (value.refit !== undefined && record(value.refit, 'refit').force_best_refit !== true) invalid('refit.force_best_refit', 'must be true')
  const steps: Fields[] = []
  let model: Fields | undefined
  for (const [index, raw] of list(pipeline, 'reopened_recipe.pipeline').entries()) {
    const path = `reopened_recipe.pipeline[${index}]`
    if (model) invalid(path, 'appears after the final model')
    const entry = record(raw, path)
    const isModel = entry.model !== undefined
    if (isModel) record(entry, path, ['model', 'name', 'finetune_params'])
    const op = record(isModel ? entry.model : entry, path, ['class', 'params'])
    const type = typeof op.class === 'string' && repositoryClasses.get(op.class)
    if (!type) invalid(path, `has unsupported class "${op.class}"`)
    const id = `repo-${type.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${index + 1}`
    const step = { id, type, params: op.params === undefined ? {} : record(op.params, path + '.params') }
    if (isModel) model = { ...step, ...(entry.finetune_params !== undefined && { finetune_params: entry.finetune_params }) }
    else steps.push(step)
  }
  if (!model) invalid('reopened_recipe.pipeline', 'needs a final model')
  const descriptor = handoff.descriptor === undefined ? undefined : record(handoff.descriptor, 'descriptor')
  // A recipe that names no validation opens with the folds of a new pipeline.
  return { cv: { folds: 5, seed: 42 }, ...settings, name: descriptor?.name ?? name ?? 'Repository best pipeline', steps, model }
}

/** Validate the actual document. Rebuilding nodes or adding catalog defaults
 * changes the recipe, including which defaults are left to Core. */
export function normalizeImportedPipeline(value: unknown): PipelineDSL {
  const input = record(value, 'pipeline')
  const pipeline = input.repository_handoff === undefined ? input : repositoryBestPipelineToDsl(input)
  checkPipeline(pipeline)
  return pipeline
}

function checkPipeline(value: unknown): asserts value is PipelineDSL {
  const dsl = record(value, 'pipeline', ['name', 'steps', 'model', 'split', 'containers', 'cv', 'generation', 'finetune_params'])
  list(dsl.steps, 'steps').forEach((step, i) => checkStep(step, `steps[${i}]`, MAIN_CHAIN_CATEGORIES))
  if (dsl.model !== undefined) checkStep(dsl.model, 'model', ['model'])
  if (dsl.split !== undefined) {
    checkStep(dsl.split, 'split', ['split'])
    for (const key of ['sweeps', 'variants', 'finetune_params']) {
      if (Object.hasOwn(dsl.split as object, key)) invalid('split.' + key, 'is not available: one run has one split')
    }
  }
  if (dsl.containers !== undefined) list(dsl.containers, 'containers').forEach((c, i) => checkContainer(c, `containers[${i}]`))
  if (dsl.finetune_params !== undefined) record(dsl.finetune_params, 'finetune_params')
  if (dsl.cv !== undefined) {
    const cv = record(dsl.cv, 'cv', ['folds', 'seed', 'strategy'])
    if (!Number.isSafeInteger(cv.folds) || Number(cv.folds) < 2) invalid('cv.folds', 'must be an integer of at least two')
    if (!Number.isSafeInteger(cv.seed)) invalid('cv.seed', 'must be an integer')
    if (cv.strategy !== undefined) oneOf(cv.strategy, 'cv.strategy', ['auto', 'sample', 'group'])
  }
  if (dsl.generation !== undefined) {
    const g = record(dsl.generation, 'generation', ['strategy', 'maxVariants'])
    oneOf(g.strategy, 'generation.strategy', ['cartesian', 'zip'])
    if (g.maxVariants !== undefined) positiveInteger(g.maxVariants, 'generation.maxVariants')
  }
  if (typeof dsl.name !== 'string') invalid('name', 'must be a string')
}

/**
 * A light, pre-run validation pass — soft *warnings* (never blocking) for the
 * structurally-possible mistakes the browser app's fixed-slot editor can't prevent by
 * construction (model-last / split-before-model are already guaranteed by the
 * canvas layout, so they need no rule). A trimmed subset of nirs4all-studio's
 * validation engine: STEP_EMPTY_BRANCHES and a
 * duplicate-consecutive-operator check. dag-ml stays authoritative at run time;
 * this is just editor guidance.
 */
export function pipelineWarnings(dsl: PipelineDSL): string[] {
  const out: string[] = []
  if (isAutonomousPipeline(dsl) && (dsl.steps.length > 0 || (dsl.containers?.length ?? 0) > 0)) {
    out.push(`${nodeByType(dsl.model!.type)?.name ?? dsl.model!.type}: external preprocessing and DAG containers are ignored because the model screens preprocessing internally.`)
  }
  const containers = dsl.containers ?? []
  // a pipeline saved with an earlier version can carry parameters its methods no longer have
  const steps = [dsl.split, ...dsl.steps, ...containers.flatMap((c) => c.branches.flatMap((b) => b.steps)), dsl.model]
  for (const step of steps) {
    if (!step) continue
    for (const stale of new Set([step, ...(step.variants ?? [])].map(staleStep))) if (stale) out.push(`The run will be refused. ${stale}`)
  }
  for (const c of containers) {
    const label = nodeByType(c.container === 'generator' ? (c.mode === 'cartesian' ? 'GeneratorCartesian' : 'GeneratorOr') : c.container === 'concat_transform' ? 'ConcatTransform' : c.container === 'merge' ? 'Merge' : 'Branch')?.name ?? c.container
    const nonEmpty = c.branches.filter((b) => b.steps.length > 0)
    // empty branch in a structural container contributes nothing to the fusion
    if (c.container !== 'generator' && nonEmpty.length < c.branches.length) {
      out.push(`${label}: ${c.branches.length - nonEmpty.length} empty branch${c.branches.length - nonEmpty.length === 1 ? '' : 'es'} — add operators or remove them (empty branches contribute nothing).`)
    }
  }
  // duplicate consecutive preprocessing op in the linear chain (likely a slip)
  for (let i = 1; i < dsl.steps.length; i++) {
    if (dsl.steps[i].type === dsl.steps[i - 1].type) {
      out.push(`Duplicate consecutive ${nodeByType(dsl.steps[i].type)?.name ?? dsl.steps[i].type} — applying it twice in a row is usually unintended.`)
    }
  }
  return out
}

/** Compact one-line summary of a step's parameters for the canvas node subtitle. */
export function paramSummary(step: PipelineStep): string {
  const entries = Object.entries(step.params ?? {})
  if (!entries.length) return ''
  return entries
    .slice(0, 3)
    .map(([k, v]) => `${k.replace(/_/g, ' ')} ${typeof v === 'number' ? v : String(v)}`)
    .join(' · ')
}

const PHASE_LABELS: Record<string, string> = {
  preprocess: 'Preprocessing',
  fit_cv: 'Cross-validation',
  select: 'Selecting',
  refit: 'Refitting',
  predict: 'Predicting',
  done: 'Done',
}
export function phaseLabel(phase: string): string {
  return PHASE_LABELS[phase] ?? phase
}
