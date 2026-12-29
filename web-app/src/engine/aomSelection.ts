/**
 * What an AOM-family estimator selected internally, summarized for display from
 * its Methods fit result (`fitResult()`). Methods names the operators and the
 * chains (`operator_names`, `chain_names`); only the branch kinds of the
 * calibration (raw, SNV, MSC) have no owner name and are labeled here.
 *
 * The scores are AOM's internal cross-validation (or, in Fast mode, its
 * covariance screening criterion) inside the training data of the fit. They
 * describe the internal selection and are never outer out-of-fold or test scores.
 */

/** One screened candidate (a branch and chain, or one operator) with its internal score. */
export interface AomCandidate {
  label: string
  score: number
}

export interface AomSelection {
  methodId: string
  /** `cv_rmse`: internal mean-fold validation RMSE (lower is better);
   *  `screening`: Fast-mode covariance screening criterion (higher is better). */
  criterion: 'cv_rmse' | 'screening'
  /** the selected preprocessing (branch › chain, or operator per component) */
  selected: string
  /** the best candidates, best first; the selected one is first unless the
   *  criterion cannot rank it (POP-PLS has no candidate ranking) */
  ranking: AomCandidate[]
  /** how many candidates were screened */
  candidates: number
  nComponents?: number
  alpha?: number
}

type Matrix = { data: ArrayLike<number>; rows: number; cols: number }
type FitResult = Record<string, unknown>

const BRANCHES = ['raw', 'SNV', 'MSC']

const isMatrix = (value: unknown): value is Matrix =>
  typeof value === 'object' && value !== null && 'data' in value && 'rows' in value && 'cols' in value
const ints = (value: unknown): number[] | undefined =>
  Array.isArray(value) ? value.map(Number) : undefined
const num = (value: unknown): number | undefined => (typeof value === 'number' ? value : undefined)

const strings = (value: unknown): string[] | undefined =>
  Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === 'string') ? value : undefined

/** The best `top` of finite-scored candidates, best first. */
function rank(labels: string[], scores: ArrayLike<number>, lowerIsBetter: boolean, top: number): AomCandidate[] {
  return labels.map((label, i) => ({ label, score: scores[i] }))
    .filter((candidate) => Number.isFinite(candidate.score))
    .sort((x, y) => (lowerIsBetter ? x.score - y.score : y.score - x.score))
    .slice(0, top)
}

function calibration(methodId: string, result: FitResult, top: number): AomSelection | undefined {
  const branches = ints(result.branches), chainLabels = strings(result.chain_names)
  const branch = num(result.selected_branch), chain = num(result.selected_chain_index)
  if (!branches || !chainLabels || branch === undefined || chain === undefined) return undefined
  const labels = branches.flatMap((kind) => chainLabels.map((label) => `${BRANCHES[kind] ?? `branch ${kind}`} › ${label}`))
  const selected = `${BRANCHES[branch] ?? `branch ${branch}`} › ${chainLabels[chain]}`
  const extras = { nComponents: num(result.selected_n_components), alpha: num(result.selected_alpha) }
  if (isMatrix(result.screen_scores)) {
    return { methodId, criterion: 'screening', selected, ranking: rank(labels, result.screen_scores.data, false, top), candidates: labels.length, ...extras }
  }
  const scores = result.cv_scores
  if (!isMatrix(scores) || scores.rows !== labels.length) return undefined
  // Each (branch, chain) row is scored by its best parameter (components or alpha).
  const best = Array.from({ length: scores.rows }, (_, r) => {
    let value = Infinity
    for (let k = 0; k < scores.cols; k++) {
      const v = scores.data[r * scores.cols + k]
      if (Number.isFinite(v) && v < value) value = v
    }
    return value
  })
  return { methodId, criterion: 'cv_rmse', selected, ranking: rank(labels, best, true, top), candidates: labels.length, ...extras }
}

function operatorSelection(methodId: string, result: FitResult, top: number): AomSelection | undefined {
  const labels = strings(result.operator_names)
  if (!labels) return undefined
  const nComponents = num(result.selected_n_components)
  const index = num(result.selected_operator_index)
  if (index !== undefined && isMatrix(result.operator_scores)) {
    return { methodId, criterion: 'cv_rmse', selected: labels[index], ranking: rank(labels, result.operator_scores.data, true, top), candidates: labels.length, nComponents }
  }
  const perComponent = ints(result.selected_operator_indices)
  if (!perComponent?.length) return undefined
  // AOM-PLS-DA with a global selection repeats one operator for every component.
  const selected = perComponent.every((op) => op === perComponent[0])
    ? labels[perComponent[0]] : perComponent.map((op, k) => `c${k + 1}: ${labels[op]}`).join(' · ')
  return { methodId, criterion: 'cv_rmse', selected, ranking: [], candidates: labels.length, nComponents }
}

/**
 * The internal selection of an AOM-family fit (`aom_pop.calibration`,
 * `aom_pop.aom_pls`, `aom_pop.pop_pls`, `aom_pop.aom_pls_da`), or undefined for
 * another method or a fit result without these entries.
 */
export function summarizeAomFit(methodId: string, result: FitResult | null | undefined, top = 5): AomSelection | undefined {
  if (!result) return undefined
  // Core returns arrays of rows. The multimodal Methods host returns matrices.
  result = Object.fromEntries(Object.entries(result).map(([name, value]) => [
    name, Array.isArray(value) && Array.isArray(value[0])
      ? { rows: value.length, cols: value[0].length, data: value.flat() } : value,
  ]))
  if (methodId === 'aom_pop.aom_ridge_classifier' && isMatrix(result.candidate_scores)) {
    const { rows, cols, data } = result.candidate_scores
    if (cols !== 3 || num(result.selected_candidate_id) === undefined) return undefined
    const labels = Array.from({ length: rows }, (_, i) => `Candidate ${data[i * cols]}`)
    const scores = labels.map((_, i) => data[i * cols + 2])
    return { methodId, criterion: 'cv_rmse', selected: `Candidate ${result.selected_candidate_id}`, alpha: num(result.selected_alpha),
      ranking: rank(labels, scores, true, top), candidates: rows }
  }
  if (methodId === 'aom_pop.calibration') return calibration(methodId, result, top)
  if (['aom_pop.aom_pls', 'aom_pop.pop_pls', 'aom_pop.aom_pls_da'].includes(methodId)) return operatorSelection(methodId, result, top)
  return undefined
}

/** `label (score)` list of the ranking, for one-line display. */
export function formatRanking(selection: AomSelection, count = 3): string {
  return selection.ranking.slice(0, count).map(({ label, score }) => `${label} (${Number(score.toPrecision(4))})`).join('; ')
}

/** Display label of the internal score criterion. */
export const AOM_CRITERION_LABEL: Record<AomSelection['criterion'], string> = {
  cv_rmse: 'internal CV RMSE',
  screening: 'Fast screening, higher is better',
}
