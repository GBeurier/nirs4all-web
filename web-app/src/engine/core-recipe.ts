import { fileInput } from '@/data/file-input'
import { keepRows } from '@/data/targets'
import { chart, dataset, expand_recipe, generate, generate_variants, operator, type Answer } from 'nirs4all'
import { nodeByType } from '@/catalog/nodes'
import manifest from '@/catalog/n4m-manifest.json'
import { datasetFeatureIdentity } from './feature-identity'
import { declaredFolds, validatePartitionGroups } from './grouped-cv'
import { hasTarget } from './partition'
import { datasetRelations, physicalIdentity } from './relations'
import type { MaterializedDataset, ParamSweep, PipelineDSL, PipelineStep } from './types'

const methods = new Map(manifest.methods.map(m => ['n4m:' + m.method_id, m]))
export const jsModels: Record<string, string> = {
  MlJsKNeighborsClassifier: 'ml-knn',
  MlJsRandomForestRegressor: 'ml-random-forest#RandomForestRegression',
  MlJsRandomForestClassifier: 'ml-random-forest#RandomForestClassifier',
  MlJsDecisionTreeRegressor: 'ml-cart#DecisionTreeRegression',
  MlJsDecisionTreeClassifier: 'ml-cart#DecisionTreeClassifier',
}

const jsKeys: Record<string, string> = {
  n_neighbors: 'k', n_estimators: 'nEstimators', min_samples: 'minNumSamples', max_depth: 'maxDepth',
}

export function allSteps(dsl: PipelineDSL) {
  return [...dsl.steps, ...(dsl.containers ?? []).flatMap(c => c.branches.flatMap(b => b.steps)), ...(dsl.model ? [dsl.model] : [])]
}

function operators(dsl: PipelineDSL) {
  return allSteps(dsl).flatMap(s => s.variants?.length ? s.variants.map(v => v.type) : [s.type])
}

function retainsRows(type: string) {
  return type === 'MlJsKNeighborsClassifier' || methods.get(type)?.capabilities.some(c => c === 'retains_training_rows')
}

export function retainedSteps(dsl: PipelineDSL) {
  return operators(dsl).filter(retainsRows).map(type => nodeByType(type)?.name ?? type)
}

export const variantLimit = (dsl: PipelineDSL) => dsl.generation?.maxVariants ?? 1000

export function hasSearch(dsl: PipelineDSL): boolean {
  return !!dsl.finetune_params || (dsl.containers ?? []).some(c => c.container === 'generator')
    || allSteps(dsl).some(s => s.finetune_params || s.variants?.length || Object.keys(s.sweeps ?? {}).length)
}

// Core supplies validation folds for searches without an explicit splitter.
// A regressor used on class indicators needs the Web one-column-per-class fit.
export function usesCoreRun(ds: MaterializedDataset, dsl: PipelineDSL): boolean {
  if (!dsl.model || (!dsl.cv && !dsl.split && !hasSearch(dsl))) return false
  // A copy with its own reference is an observation in the Web adapter.
  // Core copies must inherit the parent's reference.
  if (ds.originIds?.some((parent, i) => parent != null && ds.y[i] !== ds.y[ds.sampleIds.indexOf(parent)])) return false
  return operators(dsl).every(type => ds.taskType === 'regression'
    || !(methods.get(type)?.roles.includes('regressor') || type.endsWith('Regressor')))
}

export function validationSteps(ds: MaterializedDataset, cv: PipelineDSL['cv'], repeated?: boolean) {
  if (!cv || ds.folds?.length) return []
  const grouped = (repeated ?? physicalIdentity(ds).repeated) || (cv.strategy !== 'sample' && !!ds.groupIds)
  return [{
    split: grouped ? 'group_kfold' : ds.taskType !== 'regression' ? 'stratified_kfold' : 'kfold',
    params: { n_splits: cv.folds, ...(!grouped && { shuffle: true, random_state: cv.seed }) },
  }]
}

export async function recipeInput(ds: MaterializedDataset, dsl: PipelineDSL) {
  const cv = dsl.cv
  // A split step replaces the partition of the dataset, as its panel says.
  const replaced = dsl.split ? ds.partitions.filter(p => p === 'test').length : 0
  if (replaced) ds = { ...ds, partitions: ds.partitions.map(p => p === 'test' ? 'train' : p) }
  validatePartitionGroups(ds)
  const keep = ds.partitions.map((p, i) => !ds.augmented?.[i] || (p === 'train' && hasTarget(ds, i)))
  const positions = keep.flatMap((ok, i) => ok ? [i] : [])
  if (positions.length !== ds.nSamples) ds = keepRows(ds, keep)
  const identity = physicalIdentity(ds)
  const ids = positions.map(i => 's' + i)
  const originalId = new Map(identity.observationHandle.map((id, i) => [id, ids[i]]))
  // GroupKFold uses the labels to break ties. Component numbers depend on
  // display order (held-out rows first), so preserve IO's labels verbatim.
  const ungrouped = cv?.strategy === 'sample' && !ds.folds?.length && !!ds.groupIds
  const groups = !ungrouped && ds.groupIds || (identity.repeated ? identity.physicalLabel : undefined)
  if (cv?.strategy === 'group' && !groups && !ds.folds?.length) throw new Error('Grouped CV requires groups or repetitions. Upload group_id in metadata or choose a repetition column.')
  const relations = datasetRelations(ds, identity)
  const copies = relations.map(r => r.origin_id === null ? null : originalId.get(r.origin_id)!)
  if (dsl.split && (ds.groupIds || copies.some(Boolean))) throw new Error('A row-wise split cannot override declared groups/origins. Remove the split step and upload group-safe Train/Test files.')
  if (dsl.split && identity.repeated) throw new Error('A row-wise split cannot separate the repeated scans of one physical sample. Remove the split step and upload separate Train/Test files.')
  const counts = new Set([...identity.rowsOf.values()].filter(([i]) => ds.partitions[i] === 'train' && hasTarget(ds, i) && !ds.augmented?.[i]).map(r => r.length))
  const aggregate = counts.size > 1 && operators(dsl).some(type => {
    const m = methods.get(type)
    return !m || (m.roles.some(role => role === 'regressor' || role === 'classifier')
      && !['optional', 'required'].includes(m.inputs.sample_weight))
  })
  const classification = ds.taskType !== 'regression'
  const split = validationSteps(ds, cv, identity.repeated)
  const holdout = !cv && !!dsl.split
  const train = positions.flatMap((_, i) => !copies[i] && ds.partitions[i] === 'train' && hasTarget(ds, i) ? [i] : [])
  if (!train.length) throw new Error('This run has no train sample left with a target. Held-out test samples are never used for fitting.')
  const folds = holdout ? undefined : declaredFolds(ds, ids, train)
  const cut = ungrouped ? new Set(train.map(i => ds.groupIds![i])).size : 0
  // The record of a file names its repetitions, and Core then ranks every scan.
  // Equal scans are declared as units instead, so that the ranking counts samples.
  const source = !holdout && !ungrouped && (!identity.repeated || aggregate) && await fileInput(ds)
  if (source) {
    const rowsOf = new Map([...identity.rowsOf.values()].map(rows => [identity.physicalLabel[rows[0]]!, rows]))
    return { data: source.data, holdout, split, ds, positions, key: ds.repetition,
      identity: { ...identity, observationHandle: source.ids, ...(identity.repeated && { rowsOf }) },
      aggregate, fromFile: true, replaced, cut }
  }
  const metadata = Object.fromEntries((ds.metadata ?? []).filter(c => !/^(origin_id|group_id|augmented|repetition_id)$/i.test(c.name)).map(c => [c.name, c.values]))
  let key = 'physical_sample'
  while (Object.hasOwn(metadata, key)) key += '_'
  if (identity.repeated) metadata[key] = identity.sampleHandle
  const targets = classification && ds.classes ? ds.classes.map((label, i) => {
    if (!hasTarget(ds, i)) return null
    return ds.yRaw && String(ds.yRaw[i]) === label ? ds.yRaw[i] : label
  }) : ds.y
  const features = datasetFeatureIdentity(ds)
  const matrix = { data: ds.X, rows: ds.nSamples, cols: ds.nFeatures }
  const options = {
    sample_ids: ids, partition: ds.partitions.map((p, i) => hasTarget(ds, i) ? p : 'predict'), folds, groups, metadata,
    ...(aggregate ? { aggregate: key, repetition: key } : { independent_unit_ids: identity.repeated ? key : undefined }),
    target_names: [ds.targetName], task_type: classification ? 'classification' as const : 'regression' as const,
    // Header numbers without a known unit are names, not wavelengths.
    ...(features?.axis && (features.unit === 'nm' || features.unit === 'cm-1')
      ? { wavelengths: features.axis, unit: features.unit } : { feature_names: features?.names }),
  }
  let data = await dataset(matrix, targets, options)
  if (copies.some(Boolean)) {
    // origin_ids links the family. copy_of also excludes copies from validation and scores.
    data = await dataset({ ...data.toJSON(), copy_of: copies, origin_ids: copies.map((parent, i) => parent ?? ids[i]) })
  }
  if (holdout) {
    // An ordinary DSL splitter would refit on the validation rows too.
    // Bind the first owner fold as an explicit validation partition.
    const view = await chart('folds', { dataset: data, pipeline: await recipe(dsl, []) })
    const validation = new Set(view.folds[0].validation_sample_ids)
    data = await dataset(matrix, targets, { ...options, partition: options.partition.map((p, i) => validation.has(ids[i]) ? 'val' : p) })
  }
  return { data, holdout, split, identity: { ...identity, observationHandle: ids }, aggregate, key, ds, positions, fromFile: false, replaced, cut }
}

export function sweepChoice(s: ParamSweep) {
  if (s.type === 'or') return { _or_: s.choices }
  if (s.type === 'log_range') return { _log_range_: [s.from, s.to, s.count ?? 5] }
  return { _range_: [s.from, s.to, s.step ?? 1] }
}

function stepEntry(s: PipelineStep): unknown {
  if (s.variants?.length) return { _or_: s.variants.map(v => stepEntry({ ...s, ...v, variants: undefined })) }
  const params = { ...s.params }
  for (const [name, sweep] of Object.entries(s.sweeps ?? {})) params[name] = sweepChoice(sweep)
  const js = jsModels[s.type]
  const op = js ? operator(js, {
    ...(js === 'ml-knn' ? { k: 5 } : js.includes('RandomForest') ? { noOOB: true, nEstimators: 100, seed: 42 } : { minNumSamples: 3, maxDepth: 20 }),
    ...Object.fromEntries(Object.entries(params).map(([k, v]) => [jsKeys[k] ?? k, v])),
  }) : operator(s.type, params)
  switch (nodeByType(s.type)?.category) {
    case 'model': return { model: op, ...(retainsRows(s.type) && { allow_training_rows_in_artifact: true }), ...(s.finetune_params && { finetune_params: s.finetune_params }) }
    case 'filter': return { sample_filter: op }
    case 'augmentation': return { sample_augmentation: op }
    default: return op
  }
}

function chain(dsl: PipelineDSL, fixed = new Map<PipelineStep, PipelineStep>()): unknown[] {
  const entry = (s: PipelineStep) => stepEntry(fixed.get(s) ?? s)
  const steps = dsl.steps.map(entry)
  for (const c of dsl.containers ?? []) {
    const branches = c.branches.map(b => b.steps.map(entry))
    if (c.container === 'generator') {
      steps.push(c.mode === 'cartesian' ? {
        _cartesian_: branches.map((b, i) => ({ _or_: c.branches[i].optional ? [null, ...b] : b })),
        ...(c.count !== undefined && { count: c.count }),
      } : { _or_: branches })
    } else if (branches.length >= 2) {
      if (c.output === 'predictions') steps.push({ branch: branches }, { merge: 'predictions' })
      else steps.push({ concat_transform: branches })
    }
  }
  const model = fixed.get(dsl.model!) ?? dsl.model!
  steps.push(stepEntry({ ...model, finetune_params: model.finetune_params ?? dsl.finetune_params }))
  return steps
}

// Pair parameters across steps by asking Core for the zip, then express
// each complete row of the zip as one alternative in the same recipe.
export async function recipe(dsl: PipelineDSL, split: unknown[]) {
  const prefix = [...(dsl.split ? [{ split: dsl.split.type, params: dsl.split.params }] : []), ...split]
  if (dsl.generation?.strategy !== 'zip') return [...prefix, ...chain(dsl)]
  const steps = allSteps(dsl)
  const dimensions = steps.flatMap((s, i) => Object.entries(s.sweeps ?? {}).map(([name, sweep]) => ({ i, name, sweep })))
  if (!dimensions.length) return [...prefix, ...chain(dsl)]
  const choices: Record<string, unknown[]> = {}
  for (const [j, d] of dimensions.entries()) choices['d' + j] = await generate_variants(sweepChoice(d.sweep))
  const pairs = await generate(choices, { strategy: 'zip', max_variants: variantLimit(dsl) })
  return [...prefix, { _or_: pairs.map(pair => {
    const fixed = steps.map(s => ({ ...s, params: { ...s.params }, sweeps: undefined }))
    dimensions.forEach(({ i, name }, j) => {
      const value = pair.choices['d' + j].value
      fixed[i].params[name] = value
      fixed[i].variants = fixed[i].variants?.map(v => ({ ...v, params: { ...v.params, [name]: value } }))
    })
    return chain(dsl, new Map(steps.map((s, i) => [s, fixed[i]])))
  }) }]
}

// A single holdout is already bound to the dataset by recipeInput.
export async function expandRunRecipe(dsl: PipelineDSL, split: unknown[], stop = variantLimit(dsl)) {
  const pipeline = await recipe(dsl.cv ? dsl : { ...dsl, split: undefined }, split)
  const expanded = await expand_recipe(pipeline, { random_state: dsl.cv?.seed ?? 0, stop })
  return { pipeline, expanded }
}

export async function countVariants(dsl: PipelineDSL, split: unknown[] = []): Promise<number> {
  const { expanded } = await expandRunRecipe(dsl, split, 1)
  return expanded.total_count
}

export function operatorStep(id: string, operator: string, params: Record<string, unknown>): PipelineStep {
  const js = Object.keys(jsModels).find(t => 'javascript:' + jsModels[t] === operator)
  const { method_id, ...values } = params
  return { id, type: js ?? operator, params: js ? Object.fromEntries(Object.entries(values).map(([k, v]) =>
    [Object.keys(jsKeys).find(name => jsKeys[name] === k) ?? k, v])) : values }
}

// Read the same entries chain writes. A zip wraps the whole chain in one
// alternative, a generator wraps only the steps at its own position.
export function expandedPipeline(dsl: PipelineDSL, value: Answer[], best?: Answer, folds: Answer[] = []) {
  const body = value.filter(entry => !entry.split)
  const entries = body.length === 1 && Array.isArray(body[0]) ? body[0] : body
  const labels: string[] = []
  let index = 0
  function read(entry: Answer, patch?: Answer) {
    const op = entry.model ?? entry.sample_filter ?? entry.sample_augmentation ?? entry
    const params = { ...op.params, ...patch }
    const tuning = entry.finetune_params
    const choices = Object.keys(tuning?.model_params ?? {}).map(name => {
      if (!patch) delete params[name]
      const values = folds.filter(f => f.best_params?.[name] != null).map(f => f.fold_id + '=' + f.best_params[name])
      return name + ' chosen in each fold' + (values.length ? ' (' + values.join(', ') + ')' : '')
    })
    const step = operatorStep('step-' + index++, op.class, params)
    if (tuning && !patch) step.finetune_params = tuning
    labels.push([step.type, ...Object.entries(step.params).map(([k, v]) => k + '=' + v), ...choices].join(' '))
    return step
  }
  let pos = 0
  const steps = dsl.steps.map(() => read(entries[pos++]))
  const containers = []
  for (const c of dsl.containers ?? []) {
    if (c.container === 'generator') {
      const chosen = entries[pos++].filter(Boolean).map((op: Answer) => read(op))
      if (chosen.length) containers.push({ id: c.id, container: c.container, branches: [{ id: c.id + '-chosen', steps: chosen }] })
    } else if (c.branches.length >= 2) {
      const entry = entries[pos++]
      const branches = entry.concat_transform ?? entry.branch
      containers.push({ ...c, branches: c.branches.map((b, i) => ({
        ...b, steps: branches[i].map((op: Answer) => read(op)),
      })) })
      if (entry.branch) pos++ // merge
    }
  }
  const model = read(entries[pos], best)
  const pipeline: PipelineDSL = { name: dsl.name, cv: dsl.cv, split: dsl.split, steps, model, ...(containers.length && { containers }) }
  return { pipeline, label: labels.join(' · ') }
}
