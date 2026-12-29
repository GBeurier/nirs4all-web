import { expand_recipe, load_model, native_json, predict, results, run, type Answer } from 'nirs4all'
import dataPackage from './wasm/dagml-data/package.json'
import { chosenPipeline, cvInput, jsModels, recipe } from './core-recipe'
import { checkInputColumns, datasetFeatureIdentity } from './feature-identity'
import { missingTargetCount, missingTargetMessage } from './partition'
import type { FittedPipeline, MaterializedDataset, Metrics, PipelineDSL, PredRow, PredictResult, RawObservationBlock, RunOptions, RunResult, ScoreNode } from './types'

export type CoreModel = FittedPipeline & { state: { core: string } }
export function isCoreModel(model: FittedPipeline): model is CoreModel {
  return typeof (model.state as Partial<CoreModel['state']> | null)?.core === 'string'
}

function probabilities(values: number[] | undefined, names: string[], classes: string[]) {
  if (!values?.length) return undefined
  return classes.map(label => {
    const index = names.indexOf(label)
    if (index < 0 || !Number.isFinite(values[index])) throw new Error(`Missing probability for class "${label}".`)
    return values[index]
  })
}

// Reuse the validated model across perturbation batches in one explanation.
export function corePredictor(model: CoreModel, names?: string[]) {
  // Only the four library constructors offered by the editor may be
  // resolved from an imported run. Pass the original bytes to the reader.
  JSON.parse(model.state.core, (_key, value) => {
    if (typeof value === 'string' && value.startsWith('javascript:') && !Object.values(jsModels).includes(value.slice(11))) {
      throw new Error('This JavaScript model is not in the Web catalog.')
    }
    return value
  })
  let loaded: ReturnType<typeof load_model> | undefined
  return async (X: Float64Array, rows: number, cols: number): Promise<PredictResult> => {
    checkInputColumns(model, cols, names)
    loaded ??= load_model(model.state.core)
    const answer = await predict(await loaded, { data: X, rows, cols })
    const classes = model.classes
    if (!classes) return { values: Float64Array.from(answer.y_pred) }
    const labels = answer.y_pred.map(String)
    if (labels.some(label => !classes.includes(label))) throw new Error('Core returned a label outside the fitted classes.')
    const columns = answer.class_names?.map(String) ?? []
    return {
      labels, values: Float64Array.from(labels, label => classes.indexOf(label)),
      ...(answer.y_proba?.length && { probabilities: answer.y_proba.map(row => probabilities(row as number[], columns, classes)!) }),
    }
  }
}

function metrics(row: Answer): Metrics {
  const values = row.scores[row.partition]
  const n = row.independent_units?.predictions.unit_ids.length ?? row.y_true.filter((v: unknown) => v != null).length
  const out: Metrics = { n }
  for (const key of ['rmse', 'mae', 'r2', 'accuracy', 'balanced_accuracy'] as const) {
    if (Number.isFinite(values[key])) out[key] = values[key]
  }
  if (Number.isFinite(values.f1_macro)) out.f1 = values.f1_macro
  return out
}

export async function runCoreCV(ds: MaterializedDataset, dsl: PipelineDSL, opts: RunOptions): Promise<RunResult> {
  const { signal, onProgress } = opts
  signal?.throwIfAborted()
  const cv = dsl.cv!
  const missingTargets = missingTargetCount(ds)
  onProgress?.({ phase: 'preprocess', pct: 1, message: missingTargets ? missingTargetMessage(missingTargets) : 'Preparing training rows' })
  const { data, split, identity } = await cvInput(ds, cv)
  if (dsl.split && ds.groupIds) throw new Error('A row-wise split cannot override declared groups/origins.')
  if (dsl.split && identity.repeated) throw new Error('A row-wise split cannot separate the repeated scans of one physical sample.')
  const pipeline = await recipe(dsl, split)
  const cap = dsl.generation?.maxVariants ?? 64
  const expanded = await expand_recipe(pipeline, { random_state: cv.seed, stop: 1 })
  if (expanded.total_count > cap) throw new Error(`The recipe has ${expanded.total_count} variants. The limit is ${cap}.`)
  signal?.throwIfAborted()
  const seen = new Map<string, number>()
  let pct = 5
  const fit = await run(pipeline, data, {
    random_state: cv.seed, refit: true, save_artifacts: false,
    progress(task) {
      signal?.throwIfAborted()
      if (!seen.has(task.variant_id)) seen.set(task.variant_id, seen.size + 1)
      const refit = task.phase === 'REFIT'
      pct = Math.max(pct, refit ? 90 : Math.round(5 + 78 * task.folds_done / Math.max(1, task.folds_total)))
      onProgress?.({
        variant: expanded.total_count > 1 ? { index: seen.get(task.variant_id)!, total: expanded.total_count } : undefined,
        phase: refit ? 'refit' : 'fit_cv', pct, message: refit ? 'final fit' : `${task.variant_id} · ${task.fold_id} · ${task.node_id}` })
    },
  })
  signal?.throwIfAborted()
  const outcome = fit.outcome
  const selected = outcome.selected_variant_id
  const output = outcome.outputs[0].binding.node_id
  const query: Answer[] = await results(fit, 'query')
  const rows = query.filter(r => r.variant_id === selected && r.model_id === output)
  const validation = rows.filter(r => r.partition === 'val')
  const pooled = validation.find(r => r.fold_id === 'avg')
  const finals = rows.filter(r => r.fold_id === 'final')
  const final = finals.find(r => r.partition === 'test' && r.y_true.some((v: unknown) => v != null)) ?? finals.find(r => r.partition === 'train')
  if (!pooled || !final) throw new Error('Core returned no validation or refit predictions for the selected model.')
  const vocabulary: (number | string)[] = await results(fit, 'classes')
  const classes = vocabulary.length ? vocabulary.map(String).sort() : undefined
  // Numeric query rows already contain the labels. Unit tables store
  // indices into the owner's vocabulary for both numeric and text classes.
  const decode = (v: number, unit = false) => !unit && typeof vocabulary[0] === 'number' ? String(v) : String(vocabulary[v])
  const observation = new Map(identity.observationHandle.map((id, i) => [id, i]))
  const node = (r: Answer, id: string, name: string, kind: ScoreNode['kind']): ScoreNode => {
    const units = r.independent_units
    if (identity.repeated && !units) throw new Error('Core did not score the declared physical samples.')
    const keys: string[] = units ? units.predictions.unit_ids.map((u: Answer) => u.id) : r.sample_ids
    const predictions: PredRow[] = []
    const confusion = classes && { labels: classes, matrix: classes.map(() => classes.map(() => 0)) }
    keys.forEach((key, j) => {
      const i = units ? identity.rowsOf.get(key)?.[0] : observation.get(key)
      if (i === undefined) throw new Error(`Core returned an unknown prediction identity: ${key}`)
      const truth = units ? units.y_true.values[j][0] : r.y_true[j]
      if (truth == null) return
      const value = units ? units.predictions.values[j][0] : r.y_pred[j]
      const sampleId = identity.physicalLabel[i] ?? ds.sampleIds[i]
      const observationId = !units && ds.observationIds?.[i] || undefined
      if (classes && confusion) {
        const actualLabel = decode(truth, !!units), predictedLabel = decode(value, !!units)
        const actual = classes.indexOf(actualLabel), predicted = classes.indexOf(predictedLabel)
        if (actual < 0 || predicted < 0 || (ds.classes && ds.classes[i] !== actualLabel)) throw new Error(`Unmatched class label for ${sampleId}.`)
        confusion.matrix[actual][predicted]++
        predictions.push({ sampleId, observationId, actual, predicted, actualLabel, predictedLabel, residual: predicted - actual,
          probabilities: units ? undefined : probabilities(r.y_proba[j], r.class_names, classes) })
      } else predictions.push({ sampleId, observationId, actual: truth, predicted: value, residual: value - truth })
    })
    return {
      id, name, kind, status: 'completed', metrics: metrics(r), predictions, confusion,
      scoreContext: {
        unit: identity.physicalKey === 'row' ? 'observation' : 'sample', identityBasis: identity.basis, physicalKey: identity.physicalKey,
        nObservations: r.y_true.filter((v: unknown) => v != null).length,
        nPhysicalSamples: identity.physicalKey === 'row' ? null : predictions.length,
        rawObservationMetrics: units ? 'not-computed' : undefined,
        aggregation: units && !classes ? 'dag:sample:mean' : 'core',
      },
    }
  }
  const folds = validation.filter(r => /^fold\d+$/.test(r.fold_id))
  const raw = (r: Answer): RawObservationBlock => ({
    fold_id: r.fold_id, partition: r.partition === 'val' ? 'validation' : r.partition, observation_ids: r.sample_ids, target_names: r.target_names,
    values: r.y_pred.map((v: number) => [classes ? classes.indexOf(decode(v)) : v]),
    ...(classes && { labels: r.y_pred.map((v: number) => decode(v)),
      probabilities: r.y_proba?.map((row: number[]) => probabilities(row, r.class_names, classes)) }),
  })
  const records: Answer[] = outcome.variant_records ?? []
  const report: Answer[] = records.length ? await results(fit, 'report') : []
  const variants = records.length ? report.flatMap(item => {
    const record = records.find(v => v.variant_id === item.variant_id)
    const row = query.find(r => r.variant_id === item.variant_id && r.model_id === item.model_id && r.fold_id === 'avg' && r.partition === 'val')
    if (!record || !row) return []
    const pipeline = chosenPipeline(dsl, record.choices)
    const label = record.choices.map((choice: Answer) => {
      const { method_id, ...params } = choice.params
      return [choice.operator, ...Object.entries(params).map(([k, v]) => `${k}=${v}`)].join(' ')
    }).join(' · ')
    return [{ variantId: item.variant_id, label, metrics: metrics(row), selected: item.variant_id === selected, pipeline }]
  }) : undefined
  const effective = variants?.find(v => v.selected)?.pipeline ?? dsl
  const fitted = final.best_params && effective.model ? {
    ...effective, finetune_params: undefined,
    model: { ...effective.model, finetune_params: undefined, params: { ...effective.model.params, ...final.best_params } },
  } : effective
  const pkg = fit.toJSON().package
  const binding = outcome.data_identities[0]
  const result: RunResult = {
    id: outcome.run_id, pipelineName: dsl.name, taskType: ds.taskType, targetName: ds.targetName,
    seed: cv.seed, engine: 'dag-ml-wasm + libn4m', scoreMetric: pooled.metric, createdAt: new Date().toISOString(),
    refit: node(final, 'refit', 'Refit · ' + final.partition, 'refit'), cv: node(pooled, 'cv', 'CV Scores', 'cv'),
    folds: folds.map((r, i) => node(r, 'fold-' + (i + 1), 'Fold ' + (i + 1), 'fold')),
    model: { dsl: fitted, taskType: ds.taskType, nFeatures: ds.nFeatures, features: datasetFeatureIdentity(ds), classes, state: { core: native_json(fit) } },
    variantCount: records.length || 1, variants,
    ...(missingTargets && { missingTargets }),
    ...(fit.run?.warnings?.length && { warnings: fit.run.warnings }),
    lineage: { engine: 'dag-ml-wasm', phase: 'FIT_CV+REFIT+PREDICT', variantCount: records.length || 1, refitProfile: 'nirs4all-core', compiled: true, executed: true, refitExecuted: true, selectedVariant: selected,
      folds: folds.length, foldSet: outcome.effective_plan.fold_set, packageFingerprint: pkg.package_fingerprint,
      dataProvider: { layer: 'dag-ml-data', status: 'materialized', version: dataPackage.version,
        representation: pkg.template.graph.nodes[0].ports.inputs[0].representation,
        fingerprints: { schema: binding.schema_fingerprint, plan: binding.plan_fingerprint, relation: binding.relation_fingerprint } } },
    ...(identity.repeated && { rawObservationPredictions: {
      cv: folds.map(raw), heldout: raw(final),
      identity: Object.fromEntries(identity.observationHandle.map((id, i) => [id, {
        sampleId: identity.physicalLabel[i] ?? ds.sampleIds[i], observationId: ds.observationIds?.[i] ?? null,
      }])),
    } }),
  }
  signal?.throwIfAborted()
  onProgress?.({ phase: 'done', pct: 100 })
  return result
}
