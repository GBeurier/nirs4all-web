import type { ChainPredictions, InspectorChain, ScoreRef } from 'nirs4all-ui/inspector'
import type { MaterializedDataset, Metrics, PredRow, RunResult, ScoreNode } from '@/engine/types'
import { variantChains } from './_helpers'
import { AOM_CRITERION_LABEL, formatRanking, type AomSelection } from '@/engine/aomSelection'

const DIRECTIONS = { rmse: true, mae: true, r2: false, accuracy: false, balanced_accuracy: false, f1: false } as const
type Metric = keyof typeof DIRECTIONS
const knownMetric = (key: string): key is Metric => Object.hasOwn(DIRECTIONS, key)
const valueOf = (metrics: Metrics | undefined, metric: Metric): number | null => {
  const value = metrics?.[metric]
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

/** Same owner score-node context used by engine/rt-result.ts; no row inference. */
export const selectionValidation = (run: RunResult): boolean => run.refit.scoreContext?.evaluation === 'selection_validation'
export const refitIsTest = (run: RunResult): boolean => !selectionValidation(run) && /test/i.test(run.refit.name)

/** The run's final node is a training resubstitution score: an owner refit block that is neither a
 *  held-out test nor a selection validation. An owner result that carries only CV fold blocks has no
 *  refit; its last fold stands in as the final node and stays a validation score, never a training one. */
export const trainingRefit = (run: RunResult): boolean => run.refit.kind === 'refit' && !selectionValidation(run) && !refitIsTest(run)

/** The internal AOM selection of the run's refit model (absent for other models). */
function refitAomSelection(run: RunResult): AomSelection | undefined {
  const choice = (run.model.state as { aomSelection?: AomSelection } | null)?.aomSelection
  if (choice) return choice
  const model = (run.model.state as { model?: { aomSelection?: AomSelection } } | null)?.model
  return typeof model === 'object' && model !== null ? model.aomSelection : undefined
}

/** Inspector params of an AOM selection. Its scores are AOM's internal CV (or
 *  Fast screening) inside the refit training data, labelled as such. */
function aomParams(aom: AomSelection): Record<string, string | number> {
  const params: Record<string, string | number> = { 'AOM chain': aom.selected, 'AOM candidates': aom.candidates }
  if (aom.ranking.length > 1) params[`AOM top chains (${AOM_CRITERION_LABEL[aom.criterion]})`] = formatRanking(aom)
  if (aom.nComponents !== undefined) params['AOM n_components'] = aom.nComponents
  if (aom.alpha !== undefined) params['AOM alpha'] = Number(aom.alpha.toPrecision(4))
  return params
}

/** Training resubstitution is available only through an explicit UI opt-in. */
export const defaultEvaluationScore = (run: RunResult): ScoreNode | null =>
  run.cv ?? (trainingRefit(run) ? null : run.refit)

export function scoreEvaluationLabel(run: RunResult, score: ScoreNode): string {
  if (score.scoreContext?.evaluation === 'selection_validation') return 'Selection validation'
  if (score.kind === 'cv') return 'CV validation'
  if (score.kind === 'fold') return 'CV fold validation'
  return refitIsTest(run) ? 'Held-out test' : 'Training resubstitution'
}

/** The owner supplied CV validation scores: an aggregate block, or fold blocks without one. */
const hasCvScores = (run: RunResult): boolean => Boolean(run.cv) || run.folds.length > 0

export function inspectorScoreRef(run: RunResult, score: ScoreNode, refs: readonly ScoreRef[], metric: string = run.scoreMetric): string | null {
  const protocol = score.kind === 'cv' || score.kind === 'fold' ? 'cv'
    : selectionValidation(run) ? 'selection_validation' : refitIsTest(run) ? 'final' : 'refit-resubstitution'
  return (refs.find((ref) => ref.protocol === protocol && ref.metric === metric)
    ?? refs.find((ref) => ref.protocol === protocol))?.key ?? null
}

export function scoreForInspectorRef(run: RunResult, ref: ScoreRef, previous?: ScoreNode): ScoreNode | null {
  if (ref.protocol === 'cv') return previous && (previous.kind === 'fold' || previous.kind === 'cv')
    && [run.cv, ...run.folds].some((score) => score?.id === previous.id) ? previous : run.cv ?? null
  if (ref.protocol === 'selection_validation') return selectionValidation(run) ? run.refit : null
  if (ref.protocol === 'final') return refitIsTest(run) ? run.refit : null
  return ref.protocol === 'refit-resubstitution' && trainingRefit(run) ? run.refit : null
}

/** Project owner results only; no scoring, selection, averaging or row joins by position. */
export function inspectorResults(runs: readonly RunResult[], dataset: MaterializedDataset | null, datasetName: string) {
  const metrics: Metric[] = []
  const offer = (key: string) => { if (knownMetric(key) && !metrics.includes(key)) metrics.push(key) }
  for (const run of runs) offer(run.scoreMetric)
  for (const run of runs) {
    for (const node of [run.cv, run.refit, ...run.folds]) if (node) Object.keys(node.metrics).forEach(offer)
    for (const variant of run.variants ?? []) Object.keys(variant.metrics).forEach(offer)
  }
  const scoreRefs: ScoreRef[] = []
  const addRefs = (suffix: string, partition: string, protocol: string, label: string) => {
    for (const metric of metrics) scoreRefs.push({ key: `${metric}:${suffix}`, metric, partition, protocol,
      label: `${metric.toUpperCase()} · ${label}`, lowerIsBetter: DIRECTIONS[metric] })
  }
  if (runs.some(hasCvScores)) addRefs('cv', 'validation', 'cv', 'CV validation')
  if (runs.some(selectionValidation)) addRefs('selection-validation', 'validation', 'selection_validation', 'Selection validation')
  if (runs.some(refitIsTest)) addRefs('refit', 'test', 'final', 'Refit · test')
  if (runs.some(trainingRefit)) addRefs(runs.some(refitIsTest) ? 'refit-resubstitution' : 'refit', 'train', 'refit-resubstitution', 'Refit · train (resubstitution)')
  // A refit-only training score requires an explicit host opt-in to display.
  const defaultScoreRef = scoreRefs.find((ref) => ref.protocol === 'cv')?.key
    ?? scoreRefs.find((ref) => ref.protocol === 'selection_validation')?.key
    ?? scoreRefs.find((ref) => ref.protocol === 'final')?.key ?? null
  const chains: InspectorChain[] = []
  const predictions: Record<string, ChainPredictions> = {}
  const unavailablePredictions: Record<string, string> = {}
  const defaultCompare: string[] = []
  const chainRuns = new Map<string, RunResult>()
  const warnings = runs.flatMap(run => run.warnings ?? [])
  let sampleLinking = !dataset || new Set(dataset.sampleIds).size === dataset.sampleIds.length
  for (const run of runs) {
    const hasVariants = Boolean(run.variants?.length)
    const variants = hasVariants ? run.variants! : [{
      variantId: 'single', label: run.pipelineName, selected: true, pipeline: run.model.dsl, metrics: run.cv?.metrics ?? (selectionValidation(run) ? run.refit.metrics : {}),
    }]
    const projected = variantChains(variants, run.taskType).chains
    for (const variant of variants) {
      const id = JSON.stringify([run.id, variant.variantId])
      const base = projected.get(variant.variantId)!
      const scores: Record<string, number | null> = {}
      const foldScores: Record<string, readonly number[]> = {}
      for (const ref of scoreRefs) {
        const metric = ref.metric as Metric
        const contextMatches = ref.protocol === 'selection_validation' ? selectionValidation(run)
          : ref.protocol === 'final' ? refitIsTest(run)
          : ref.protocol === 'refit-resubstitution' ? trainingRefit(run) : hasCvScores(run)
        scores[ref.key] = !contextMatches ? null : ref.protocol === 'selection_validation'
          ? valueOf(variant.metrics, metric) : ref.protocol === 'cv'
          ? valueOf(hasVariants ? variant.metrics : run.cv?.metrics, metric)
          : variant.selected ? valueOf(run.refit.metrics, metric) : null
        if (variant.selected && ref.protocol === 'cv' && run.folds.length > 0) {
          const values = run.folds.map((fold) => valueOf(fold.metrics, metric))
          // The UI fold contract cannot carry nulls. Omit an incomplete vector;
          // never change its fold alignment by filtering or fill with zeros.
          if (values.every((value): value is number => value !== null)) foldScores[ref.key] = values
        }
      }
      // The refit model's internal AOM selection belongs to the selected variant only.
      const aom = variant.selected ? refitAomSelection(run) : undefined
      const nodes = variant.selected ? [run.cv, run.refit] : [run.cv ?? run.refit]
      const status: InspectorChain['status'] = nodes.some((node) => node?.status === 'failed') ? 'failed'
        : nodes.some((node) => node?.status === 'running') ? 'partial' : 'ok'
      chains.push({ ...base, id, runId: run.id, runLabel: run.pipelineName,
        dataset: datasetName, target: run.targetName, scores, foldScores,
        params: variant.pipeline?.model || aom ? { ...Object.fromEntries(Object.entries(variant.pipeline?.model?.params ?? {})
          .map(([name, value]) => [name, typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean'
            ? value : value == null ? null : JSON.stringify(value) ?? null])), ...(aom ? aomParams(aom) : {}) } : undefined,
        status,
        attributes: { selection: variant.selected ? 'dag-ml selected' : 'evaluated variant', ...(aom ? { 'AOM chain': aom.selected } : {}) },
      })
      chainRuns.set(id, run)
      if (!variant.selected) {
        unavailablePredictions[id] = 'Predictions unavailable in Web for a non-selected variant; only owner scores were retained.'
        continue
      }
      defaultCompare.push(id)
      const rows: { row: PredRow; partition: string; fold: string | null }[] = []
      const foldBySample = new Map<string, string | null>()
      for (const fold of run.folds) for (const row of fold.predictions) {
        foldBySample.set(row.sampleId, foldBySample.has(row.sampleId) ? null : fold.id)
      }
      // without an owner aggregate block, the CV validation rows are the fold blocks' own rows
      for (const row of run.cv ? run.cv.predictions : run.folds.flatMap((fold) => fold.predictions)) rows.push({ row, partition: 'validation', fold: foldBySample.get(row.sampleId) ?? null })
      if (selectionValidation(run)) for (const row of run.refit.predictions) rows.push({ row, partition: 'validation', fold: null })
      if (refitIsTest(run)) for (const row of run.refit.predictions) rows.push({ row, partition: 'test', fold: null })
      const unique = new Set(rows.map(({ row }) => row.sampleId)).size === rows.length
      const linkable = sampleLinking && unique
      if (!unique) sampleLinking = false
      if (rows.length === 0) {
        unavailablePredictions[id] = 'Predictions unavailable in Web: no owner CV or held-out test predictions; train resubstitution is excluded.'
        continue
      }
      predictions[id] = {
        chainId: id,
        // Local keys keep every observation visible; they are never used for
        // cross-chain linking when canonical observation identity is missing.
        sampleKeys: rows.map(({ row, partition }, index) => linkable ? row.sampleId : JSON.stringify([run.id, partition, index])),
        yTrue: rows.map(({ row }) => run.taskType === 'regression' ? row.actual : row.actualLabel ?? run.model.classes?.[row.actual] ?? row.actual),
        yPred: rows.map(({ row }) => run.taskType === 'regression' ? row.predicted : row.predictedLabel ?? run.model.classes?.[row.predicted] ?? row.predicted),
        partition: rows.map(({ partition }) => partition),
        fold: rows.map(({ fold }) => linkable ? fold : null),
        classes: run.model.classes,
      }
    }
  }
  if (!sampleLinking) warnings.push('Cross-chain agreement and sample linking are unavailable in Web: repeated sample IDs have no canonical row identity in owner predictions. Every prediction is retained separately.')
  return { chains, scoreRefs, defaultScoreRef, predictions, unavailablePredictions, defaultCompare, chainRuns, sampleLinking, warnings }
}

/** Restrict chart data to the active owner's cohort; never mix CV with test rows. */
export function inspectorPredictionsForScore(
  data: ReturnType<typeof inspectorResults>, refKey: string,
  selectedRun?: RunResult, selectedScore?: ScoreNode, allowTraining = false,
) {
  const ref = data.scoreRefs.find((candidate) => candidate.key === refKey)
  const predictions: Record<string, ChainPredictions> = {}
  const unavailable = { ...data.unavailablePredictions }
  let sampleLinking = data.sampleLinking
  for (const id of data.defaultCompare) {
    const run = data.chainRuns.get(id)!
    const node = ref && scoreForInspectorRef(run, ref, selectedRun?.id === run.id ? selectedScore : undefined)
    if (!node || (ref?.protocol === 'refit-resubstitution' && !allowTraining)) {
      unavailable[id] = 'Predictions unavailable for this run in the selected evaluation context.'
      continue
    }
    if (node.predictions.length === 0) {
      unavailable[id] = 'The owner supplied no predictions for this evaluation score.'
      continue
    }
    const unique = new Set(node.predictions.map((row) => row.sampleId)).size === node.predictions.length
    const linkable = data.sampleLinking && unique
    if (!unique) sampleLinking = false
    predictions[id] = {
      chainId: id,
      sampleKeys: node.predictions.map((row, index) => linkable ? row.sampleId : JSON.stringify([run.id, node.id, index])),
      yTrue: node.predictions.map((row) => run.taskType === 'regression' ? row.actual : row.actualLabel ?? run.model.classes?.[row.actual] ?? row.actual),
      yPred: node.predictions.map((row) => run.taskType === 'regression' ? row.predicted : row.predictedLabel ?? run.model.classes?.[row.predicted] ?? row.predicted),
      partition: node.predictions.map(() => ref!.partition),
      fold: node.kind === 'fold' ? node.predictions.map(() => node.id) : ref!.protocol === 'cv'
        ? data.predictions[id]?.partition?.flatMap((partition, index) => partition === 'validation' ? [data.predictions[id].fold?.[index] ?? null] : [])
        : node.predictions.map(() => null),
      classes: run.model.classes,
    }
    delete unavailable[id]
  }
  const warnings = [...data.warnings]
  if (!sampleLinking && warnings.length === 0) warnings.push('Cross-chain agreement and sample linking are unavailable in Web: repeated sample IDs have no canonical row identity in owner predictions. Every prediction is retained separately.')
  return { predictions, unavailable, sampleLinking, warnings }
}
