import { load_model, native_json, predict, results, run, type Answer } from 'nirs4all'
import { summarizeAomFit } from './aomSelection'
import dataPackage from './wasm/dagml-data/package.json'
import { foldLabel } from './grouped-cv'
import { expandedPipeline, expandRunRecipe, hasSearch, recipeInput, jsModels, retainedSteps, variantLimit } from './core-recipe'
import { checkInputColumns, datasetFeatureIdentity } from './feature-identity'
import { missingTargetCount, missingTargetMessage } from './partition'
import type { FittedPipeline, MaterializedDataset, Metrics, PipelineDSL, PredRow, PredictResult, RawObservationBlock, RunOptions, RunResult, ScoreNode } from './types'

export type CoreModel = FittedPipeline & { state: { core: string; external?: boolean } }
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
  // Only the library constructors offered by the editor may be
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
    if (!Number.isSafeInteger(rows) || rows < 1 || X.length !== rows * cols) throw new Error('Invalid prediction matrix shape.')
    loaded ??= load_model(model.state.core)
    const ids = model.state.external ? Array.from({ length: rows }, (_, i) => 'sample.' + i) : undefined
    const answer = await predict(await loaded, { data: X, rows, cols }, { sample_ids: ids })
    const classes = model.classes
    if (!classes) return {
      values: Float64Array.from(answer.y_pred.flat()), rows, cols: answer.target_names.length,
      targetNames: answer.target_names, ...(ids && { sampleIds: answer.sample_ids }), fallback: false,
      ...(model.dsl.model?.type.startsWith('n4m:') && { engine: 'nirs4all-methods-wasm' as const }),
    }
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

export async function runCore(ds: MaterializedDataset, dsl: PipelineDSL, opts: RunOptions): Promise<RunResult> {
  const { signal, onProgress } = opts
  signal?.throwIfAborted()
  const seed = dsl.cv?.seed ?? 0
  const missingTargets = missingTargetCount(ds)
  onProgress?.({ phase: 'preprocess', pct: 1, message: missingTargets ? missingTargetMessage(missingTargets) : 'Preparing training rows' })
  const input = await recipeInput(ds, dsl)
  ds = input.ds
  const { data, split, identity, aggregate, key } = input
  const holdout = input.holdout
  const { pipeline, expanded } = await expandRunRecipe(dsl, split)
  const cap = variantLimit(dsl)
  if (expanded.total_count > cap) throw new Error(`The recipe has ${expanded.total_count} variants. The limit is ${cap}.`)
  signal?.throwIfAborted()
  const seen = new Map<string, number>()
  let pct = 5
  const fit = await run(pipeline, data, {
    random_state: seed, refit: true, save_artifacts: false,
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
  const query: Answer[] = await results(fit, 'query', identity.repeated && (ds.taskType !== 'regression' || input.fromFile)
    ? { by_repetition: key, repetition_method: 'mean' } : {})
  const joined = (r: Answer): Answer => {
    const row = query.find(a => a.model_id === r.model_id && a.variant_id === r.variant_id
      && a.partition === r.partition && a.fold_id === r.fold_id + '_agg')
    if (!row) throw new Error('Core did not return joined predictions for the sample.')
    return row
  }
  const rows = query.filter(r => r.variant_id === selected && r.model_id === output)
  const validation = rows.filter(r => r.partition === 'val')
  const pooled = validation.find(r => r.fold_id === 'avg')
  const finals = rows.filter(r => r.fold_id === 'final')
  const train = finals.find(r => r.partition === 'train')
  const final = finals.find(r => r.partition === 'test' && r.y_true.some((v: unknown) => v != null)) ?? train
  if (!pooled || !final) throw new Error('Core returned no validation or refit predictions for the selected model.')
  const vocabulary: (number | string)[] = await results(fit, 'classes')
  const classes = vocabulary.length ? vocabulary.map(String).sort() : undefined
  // Numeric query rows already contain the labels. Unit tables store
  // indices into the owner's vocabulary for both numeric and text classes.
  const decode = (v: number, unit = false) => !unit && typeof vocabulary[0] === 'number' ? String(v) : String(vocabulary[v])
  const observation = new Map(identity.observationHandle.map((id, i) => [id, i]))
  const node = (scan: Answer, id: string, name: string, kind: ScoreNode['kind']): ScoreNode => {
    const r = aggregate ? joined(scan) : scan
    const units = r.independent_units
    const proba = classes && identity.repeated ? joined(scan) : r
    if (identity.repeated && !aggregate && !units) throw new Error('Core did not score the declared physical samples.')
    const keys: string[] = units ? units.predictions.unit_ids.map((u: Answer) => u.id) : r.sample_ids
    const probabilityRows = classes && units ? new Map<string, number>(proba.sample_ids.map((id: string, j: number) => [id, j])) : null
    const predictions: PredRow[] = []
    const confusion = classes && { labels: classes, matrix: classes.map(() => classes.map(() => 0)) }
    keys.forEach((key, j) => {
      const i = identity.repeated ? identity.rowsOf.get(key)?.[0] : observation.get(key)
      if (i === undefined) throw new Error(`Core returned an unknown prediction identity: ${key}`)
      const truth = units ? units.y_true.values[j][0] : r.y_true[j]
      if (truth == null) return
      const value = units ? units.predictions.values[j][0] : r.y_pred[j]
      const sampleId = identity.physicalLabel[i] ?? ds.sampleIds[i]
      const observationId = !identity.repeated && ds.observationIds?.[i] || undefined
      if (classes && confusion) {
        const actualLabel = decode(truth, !!units), predictedLabel = decode(value, !!units)
        const actual = classes.indexOf(actualLabel), predicted = classes.indexOf(predictedLabel)
        if (actual < 0 || predicted < 0 || (ds.classes && ds.classes[i] !== actualLabel)) throw new Error(`Unmatched class label for ${sampleId}.`)
        confusion.matrix[actual][predicted]++
        // Class positions index the confusion matrix. They have no numeric distance.
        predictions.push({ sampleId, observationId, sourceIndex: input.positions[i], actual, predicted, actualLabel, predictedLabel, residual: NaN,
          probabilities: probabilities(proba.y_proba?.[probabilityRows ? probabilityRows.get(key)! : j], proba.class_names, classes) })
      } else predictions.push({ sampleId, observationId, sourceIndex: input.positions[i], actual: truth, predicted: value, residual: value - truth })
    })
    return {
      id, name, kind, status: 'completed', metrics: metrics(r), predictions, confusion,
      scoreContext: {
        unit: identity.physicalKey === 'row' ? 'observation' : 'sample', identityBasis: identity.basis, physicalKey: identity.physicalKey,
        nObservations: scan.y_true.filter((v: unknown) => v != null).length,
        nPhysicalSamples: identity.physicalKey === 'row' ? null : predictions.length,
        rawObservationMetrics: identity.repeated ? 'not-computed' : undefined,
        aggregation: identity.repeated && !classes ? 'dag:sample:mean' : 'core',
      },
    }
  }
  const isFold = (r: Answer) => r.partition === 'val' && !['avg', 'w_avg'].includes(r.fold_id) && !r.fold_id.endsWith('_agg')
  const folds = validation.filter(isFold)
  const positions = (row: Answer) => row.sample_ids.map((id: string) => input.positions[observation.get(id)!])
  const splitRows = dsl.split && {
    train: positions(train!),
    test: positions(holdout ? folds[0] : final),
  }
  const raw = (r: Answer): RawObservationBlock => ({
    fold_id: r.fold_id, partition: r.partition === 'val' ? 'validation' : r.partition, observation_ids: r.sample_ids, target_names: r.target_names,
    values: r.y_pred.map((v: number) => [classes ? classes.indexOf(decode(v)) : v]),
    ...(classes && { labels: r.y_pred.map((v: number) => decode(v)),
      probabilities: r.y_proba?.map((row: number[]) => probabilities(row, r.class_names, classes)) }),
  })
  const records: Answer[] = outcome.variant_records ?? []
  const variants = records.length ? records.flatMap(({ variant_id }, index) => {
    const scores = query.filter(r => r.variant_id === variant_id && !r.branch_name)
    const row = scores.find(r => r.fold_id === 'avg' && r.partition === 'val')
    if (!row) return [] // failed variant
    const best = scores.find(r => r.fold_id === 'final')?.best_params
    return [{ variantId: variant_id, metrics: metrics(aggregate ? joined(row) : row), selected: variant_id === selected,
      ...expandedPipeline(dsl, expanded.variants[index].value, best, scores.filter(isFold)) }]
  }) : undefined
  const fitted = variants?.find(v => v.selected)?.pipeline ?? (hasSearch(dsl)
    ? expandedPipeline(dsl, expanded.variants[0].value, final.best_params).pipeline : dsl)
  const pkg = fit.toJSON().package
  const binding = outcome.data_identities[0]
  const warnings = [...(fit.run?.warnings ?? []), ...(fit.run?.notices ?? [])]
  if (input.fromFile && identity.repeated) warnings.push(`IO identified "${ds.repetition}" as the sample of each scan. The folds keep each sample together and the scores count it once.`)
  if (input.replaced) warnings.push(`The split step replaces the test rows of the dataset: its ${input.replaced} test rows join the training rows before the split.`)
  if (input.cut) warnings.push(`The validation unit is Samples: the ${input.cut} declared groups are not used, and one group can be in both the training and the validation part of a fold. For a new group, the validation scores are too good.`)
  if (input.countScans) warnings.push('Scan counts differ. Fitting and ranking count every scan. The displayed scores count each sample once.')
  const choices: Answer[] = fitted.model?.type.startsWith('n4m:aom_pop.') ? await results(fit, 'choices') : []
  const choice = choices.find(c => c.node_id === output && c.variant_id === selected)
  const aomSelection = choice && summarizeAomFit(choice.method_id, choice.entries)
  const refit = holdout ? node(folds[0], folds[0].fold_id, 'Selection validation', 'refit')
    : node(final, 'refit', 'Refit · ' + final.partition, 'refit')
  if (holdout) Object.assign(refit.scoreContext!, { evaluation: 'selection_validation', independent_test: false, aggregation: 'dag:single-holdout' })
  const result: RunResult = {
    id: outcome.run_id, pipelineName: dsl.name, taskType: ds.taskType, targetName: ds.targetName,
    seed, engine: 'dag-ml-wasm + libn4m', scoreMetric: pooled.metric, createdAt: new Date().toISOString(),
    refit, cv: holdout ? undefined : node(pooled, 'cv', 'CV Scores', 'cv'),
    folds: holdout ? [] : folds.map((r, i) => node(r, r.fold_id, foldLabel(ds, i, r.fold_id), 'fold')),
    model: { dsl: fitted, splitRows, taskType: ds.taskType, nFeatures: ds.nFeatures, features: datasetFeatureIdentity(ds), classes, state: { core: native_json(fit), retainedSteps: retainedSteps(dsl), aomSelection } },
    variantCount: expanded.total_count, variants,
    ...(missingTargets && { missingTargets }),
    ...(warnings.length && { warnings }),
    lineage: { engine: 'dag-ml-wasm', producerNode: output, phase: 'FIT_CV+REFIT+PREDICT', variantCount: expanded.total_count, refitProfile: 'nirs4all-core', compiled: true, executed: true, refitExecuted: true, selectedVariant: selected,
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
