import { dataset, generate, generate_variants, operator, type Fold } from 'nirs4all'
import { nodeByType } from '@/catalog/nodes'
import manifest from '@/catalog/n4m-manifest.json'
import { effectiveContainers } from './dagml'
import { datasetFeatureIdentity } from './feature-identity'
import { validatePartitionGroups } from './grouped-cv'
import { hasTarget } from './partition'
import { datasetRelations, physicalIdentity } from './relations'
import type { MaterializedDataset, ParamSweep, PipelineDSL, PipelineStep } from './types'

const methods = new Map(manifest.methods.map(m => ['n4m:' + m.method_id, m]))
export const jsModels: Record<string, string> = {
  MlJsRandomForestRegressor: 'ml-random-forest#RandomForestRegression',
  MlJsRandomForestClassifier: 'ml-random-forest#RandomForestClassifier',
  MlJsDecisionTreeRegressor: 'ml-cart#DecisionTreeRegression',
  MlJsDecisionTreeClassifier: 'ml-cart#DecisionTreeClassifier',
}

const jsKeys: Record<string, string> = {
  n_estimators: 'nEstimators', min_samples: 'minNumSamples', max_depth: 'maxDepth',
}

// Current page limits. Decide before expansion or fitting. A Core refusal
// never changes the engine. Training-row models need private checkpoints
// until the user consents to an export. AOM needs its internal rankings.
export function usesCoreCV(ds: MaterializedDataset, dsl: PipelineDSL): boolean {
  const identity = physicalIdentity(ds)
  const counts = new Set([...identity.rowsOf.values()].filter(([i]) => ds.partitions[i] === 'train' && hasTarget(ds, i)).map(r => r.length))
  const steps = [...dsl.steps, ...effectiveContainers(dsl).flatMap(c => c.branches.flatMap(b => b.steps)), ...(dsl.model ? [dsl.model] : [])]
  const unsupported = (type: string) => {
    const method = methods.get(type)
    const estimator = !method || method.roles.some(r => r === 'regressor' || r === 'classifier')
    const weights = method?.inputs.sample_weight
    return type.startsWith('n4m:aom_pop.') || (!method && !Object.hasOwn(jsModels, type))
      || method?.capabilities.some(c => c === 'retains_training_rows')
      || (counts.size > 1 && estimator && weights !== 'optional' && weights !== 'required')
      || (ds.taskType !== 'regression' && (method?.roles.includes('regressor') || type.endsWith('Regressor')))
  }
  return !!dsl.cv && !!dsl.model && !ds.originIds?.some(Boolean) && !ds.augmented?.some(Boolean)
    && !steps.some(s => unsupported(s.type) || s.variants?.some(v => unsupported(v.type)))
}

export async function cvInput(ds: MaterializedDataset, cv: NonNullable<PipelineDSL['cv']>) {
  validatePartitionGroups(ds)
  const identity = physicalIdentity(ds)
  const ids = identity.observationHandle
  const grouped = cv.strategy === 'group' || (cv.strategy !== 'sample' && !!ds.groupIds)
  const groups = grouped && ds.groupIds ? identity.repeated ? datasetRelations(ds, identity).map(r => r.group_id) : ds.groupIds
    : identity.repeated ? identity.sampleHandle : undefined
  if (grouped && !groups) throw new Error('Grouped CV requires a nonempty group_id for every training row')
  const metadata = Object.fromEntries((ds.metadata ?? []).map(c => [c.name, c.values]))
  let key = 'physical_sample'
  while (Object.hasOwn(metadata, key)) key += '_'
  if (identity.repeated) metadata[key] = identity.sampleHandle
  const sampleOf = new Map(ids.map((id, i) => [id, ds.sampleIds[i]]))
  const train = ids.filter((_, i) => ds.partitions[i] === 'train' && hasTarget(ds, i))
  if (!train.length) throw new Error('This run has no train sample left with a target. Held-out test samples are never used for fitting.')
  const folds: Fold[] | undefined = ds.folds?.length ? ds.folds.map(f => {
    const names = new Set(f.valSampleIds)
    const val = new Set(train.filter(id => names.has(sampleOf.get(id)!)))
    if (new Set([...val].map(id => sampleOf.get(id)!)).size !== names.size) throw new Error('A declared fold names an unknown or unlabelled training sample.')
    return { fold_id: 'fold' + f.foldId, train_sample_ids: train.filter(id => !val.has(id)), validation_sample_ids: [...val] }
  }) : undefined
  const classification = ds.taskType !== 'regression'
  const targets = classification && ds.classes ? ds.classes.map((label, i) => {
    if (!hasTarget(ds, i)) return null
    return ds.yRaw && String(ds.yRaw[i]) === label ? ds.yRaw[i] : label
  }) : ds.y
  const features = datasetFeatureIdentity(ds)
  const data = await dataset({ data: ds.X, rows: ds.nSamples, cols: ds.nFeatures }, targets, {
    sample_ids: ids, partition: ds.partitions.map((p, i) => hasTarget(ds, i) ? p : 'predict'), folds, groups, metadata,
    independent_unit_ids: identity.repeated ? key : undefined,
    target_names: [ds.targetName], task_type: classification ? 'classification' : 'regression',
    // Header numbers without a known unit are names, not wavelengths.
    ...(features?.axis && (features.unit === 'nm' || features.unit === 'cm-1')
      ? { wavelengths: features.axis, unit: features.unit } : { feature_names: features?.names }),
  })
  const split = folds ? [] : [{
    split: groups ? 'group_kfold' : classification ? 'stratified_kfold' : 'kfold',
    params: { n_splits: cv.folds, ...(!groups && { shuffle: true, random_state: cv.seed }) },
  }]
  return { data, split, identity }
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
    ...(js.includes('RandomForest') ? { noOOB: true, nEstimators: 100, seed: 42 } : { minNumSamples: 3, maxDepth: 20 }),
    ...Object.fromEntries(Object.entries(params).map(([k, v]) => [jsKeys[k] ?? k, v])),
  }) : operator(s.type, params)
  switch (nodeByType(s.type)?.category) {
    case 'model': return { model: op, ...(s.finetune_params && { finetune_params: s.finetune_params }) }
    case 'filter': return { sample_filter: op }
    case 'augmentation': return { sample_augmentation: op }
    default: return op
  }
}

function chain(dsl: PipelineDSL): unknown[] {
  const steps = dsl.steps.map(stepEntry)
  for (const c of effectiveContainers(dsl)) {
    const branches = c.branches.map(b => b.steps.map(stepEntry))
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
  const model = dsl.model!
  steps.push(stepEntry({ ...model, finetune_params: model.finetune_params ?? dsl.finetune_params }))
  return steps
}

// Pair parameters across steps by asking Core for the zip, then express
// each complete row of the zip as one alternative in the same recipe.
export async function recipe(dsl: PipelineDSL, split: unknown[]) {
  const prefix = [...(dsl.split ? [{ split: dsl.split.type, params: dsl.split.params }] : []), ...split]
  if (dsl.generation?.strategy !== 'zip') return [...prefix, ...chain(dsl)]
  const steps = [...dsl.steps, dsl.model!]
  const dimensions = steps.flatMap((s, i) => Object.entries(s.sweeps ?? {}).map(([name, sweep]) => ({ i, name, sweep })))
  if (!dimensions.length) return [...prefix, ...chain(dsl)]
  const choices: Record<string, unknown[]> = {}
  for (const [j, d] of dimensions.entries()) choices['d' + j] = await generate_variants(sweepChoice(d.sweep))
  const pairs = await generate(choices, { strategy: 'zip', max_variants: dsl.generation.maxVariants ?? 64 })
  return [...prefix, { _or_: pairs.map(pair => {
    const fixed = steps.map(s => ({ ...s, params: { ...s.params }, sweeps: undefined }))
    dimensions.forEach(({ i, name }, j) => { fixed[i].params[name] = pair.choices['d' + j].value })
    return chain({ ...dsl, model: fixed.pop(), steps: fixed })
  }) }]
}

// Attach the actual operators and parameters to the inspector's rows.
export function chosenPipeline(dsl: PipelineDSL, choices: { operator: string; params: Record<string, unknown> }[]): PipelineDSL {
  const steps = choices.map(({ operator, params }, i) => {
    const type = Object.keys(jsModels).find(t => 'javascript:' + jsModels[t] === operator) ?? operator
    const { method_id, ...values } = params
    return { id: 'step-' + i, type, params: values }
  })
  const model = steps.pop()
  // Core lists each branch's operators in graph order, including those
  // shared by every variant. Keep them inside their original branches.
  const structural = effectiveContainers(dsl).filter(c => c.container !== 'generator')
  const branchCount = structural.reduce((n, c) => n + c.branches.reduce((k, b) => k + b.steps.length, 0), 0)
  const branchSteps = steps.splice(steps.length - branchCount)
  const containers = structural.map(c => ({ ...c, branches: c.branches.map(b => ({
    ...b, steps: branchSteps.splice(0, b.steps.length),
  })) }))
  return { name: dsl.name, cv: dsl.cv, split: dsl.split, steps, model, ...(containers.length && { containers }) }
}
