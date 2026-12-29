import { explain, load_model, type ExplainOptions as CoreOptions } from 'nirs4all'
import { backgroundRows, type AffineCoefficients as RawAffineMap, type Matrix as PredictionMatrix } from './wasm/methods/index.js'
import { isCoreModel } from './core-run'
import { checkInputColumns } from './feature-identity'
export type { RawAffineMap, PredictionMatrix }
import type {
  AttributionResult,
  FeatureGrouping,
} from './wasm/methods/index.js'
import { makeRtError, RtErrorException } from './rt'
import type {
  ExplainAxis,
  ExplainBaseline,
  ExplainGrouping,
  ExplainMethod,
  ExplainOptions,
  ExplainRequest,
  ExplainResponse,
  ExplainRows,
  ExplanationGroup,
  ExplanationGroupSource,
  ExplanationV1,
  ImportanceProfileV1,
} from './types'

export const EXPLAIN_METHODS: readonly ExplainMethod[] = ['permutation_shap', 'kernel_shap', 'exact_shap', 'lime', 'occlusion', 'gradient', 'linear_shap']
export const EXPLAIN_DEFAULTS = {
  method: 'permutation_shap' as ExplainMethod,
  baseline: 'background' as const,
  fixedWidth: 20,
  nPermutations: 10,
  seed: 0,
  // Cost is rows x (1 + background x 2 x permutations x (groups - 1)) pipeline evaluations:
  // 10 rows x 20 background rows keep a 700-wavelength spectrum around half a minute in WASM.
  maxRows: 10,
  maxBackground: 20,
}
/** Exact group SHAP enumerates 2^G coalitions (native limit). */
export const EXACT_SHAP_MAX_GROUPS = 16

/**
 * Model evaluations an explanation will request (the Methods session plan, docs/EXPLAIN.md):
 * E0 + R (1 + B C), with B background rows for the "background" baseline and 1 otherwise,
 * E0 = B shared empty-coalition rows for "background"/"mean", and C coalitions per row.
 * Core returns attributions without a session evaluation count.
 */
export function estimateEvaluations(p: { method: ExplainMethod; baseline: ExplainBaseline; nRows: number; nBackground: number; nGroups: number; nPermutations: number; nFeatures?: number }): number {
  const interpolate = p.baseline === 'interpolate' ? 1 : 0
  const B = p.baseline === 'background' ? Math.max(1, p.nBackground) : 1
  const E0 = interpolate ? 0 : B
  const G = Math.max(1, p.nGroups)
  const all = G <= 52 ? 2 ** G - 2 : Number.POSITIVE_INFINITY
  if (p.method === 'linear_shap') return 0
  if (p.method === 'gradient') return p.nRows * (1 + 2 * Math.max(1, p.nFeatures ?? G))
  const C = p.method === 'exact_shap' ? all + interpolate
    : p.method === 'permutation_shap' ? 2 * p.nPermutations * (G - 1) + interpolate
      : p.method === 'kernel_shap' ? Math.min(all, 2 * G + 2048) + interpolate
        : p.method === 'lime' ? 999
          : G + interpolate
  return E0 + p.nRows * (1 + B * C)
}

export type ExplainBinding = Pick<typeof import('./wasm/methods/index.js'),
  'explainModel' | 'groupsFixedWidth' | 'groupsFromRanges' | 'summarizeAttributions' | 'linearShap' | 'perturbRows'>

export type PredictMatrixFn = (X: Float64Array, nRows: number, nFeatures: number) => Promise<PredictionMatrix>

export function explainRefusal(message: string, mitigation: string, capability?: string): RtErrorException {
  return new RtErrorException(makeRtError({
    verb: 'explain',
    cause: capability ? 'unsupported_capability' : 'invalid_request',
    message,
    mitigation,
    ...(capability ? { unsupported_capability: capability } : {}),
  }))
}

const invalid = (message: string, mitigation = 'Adjust the Explain settings and run again.'): never => {
  throw explainRefusal(message, mitigation)
}

const positiveInt = (value: number | undefined, fallback: number, name: string): number => {
  const v = value ?? fallback
  if (!Number.isSafeInteger(v) || v < 1) invalid(`${name} must be a positive integer (got ${v}).`)
  return v
}

function checkRows(rows: ExplainRows, nFeatures: number, name: string): void {
  if (!Number.isSafeInteger(rows.nRows) || rows.nRows < 0 || rows.X.length !== rows.nRows * nFeatures) {
    invalid(`${name} matrix shape does not match its buffer (${rows.nRows} x ${nFeatures}, ${rows.X.length} values).`)
  }
  if (rows.sourceIndices.length !== rows.nRows || rows.sourceIndices.some((i) => !Number.isSafeInteger(i) || i < 0)) {
    invalid(`${name} must carry one non-negative source index per row.`)
  }
}

/** Resolved, validated request settings (defaults applied). */
export interface ResolvedExplainSettings {
  method: ExplainMethod
  baseline: 'background' | 'interpolate' | 'mean'
  grouping: ExplainGrouping
  nPermutations: number
  seed: number
  maxRows: number
  maxBackground: number
  outputIndex: number
}

/** Validate a request before any model evaluation; throws a typed `explain` RtError. */
export function validateExplainRequest(req: ExplainRequest): ResolvedExplainSettings {
  const { nFeatures } = req
  if (!Number.isSafeInteger(nFeatures) || nFeatures < 1) invalid('The explained input has no features.')
  if (req.model.nFeatures !== nFeatures) invalid(`The model expects ${req.model.nFeatures} features; the explained rows have ${nFeatures}.`)
  if (req.model.taskType !== 'regression') {
    throw explainRefusal(
      'The browser predict paths return class scores that are not calibrated probabilities, or hard labels; Explain refuses to attribute them.',
      'Explain a regression model here, or use the nirs4all Python SDK for classifier probability explanations.',
      'class_probability_output',
    )
  }
  checkRows(req.rows, nFeatures, 'Explained rows')
  checkRows(req.background, nFeatures, 'Background rows')
  if (req.rows.nRows < 1) invalid('There are no rows to explain.')
  const method = req.method ?? EXPLAIN_DEFAULTS.method
  if (!EXPLAIN_METHODS.includes(method)) invalid(`Unknown explain method "${String(method)}".`)
  const baseline = req.baseline ?? EXPLAIN_DEFAULTS.baseline
  if (!['background', 'interpolate', 'mean'].includes(baseline)) invalid(`Unknown baseline "${String(baseline)}".`)
  if ((method === 'gradient' || method === 'linear_shap') && req.background.nRows < 1) {
    invalid(`${method === 'gradient' ? 'Local gradient' : 'Linear SHAP'} attributions are measured from the background mean and need background rows.`, 'Load the training dataset or a prediction file.')
  }
  if (baseline !== 'interpolate' && req.background.nRows < 1) {
    invalid(`The "${baseline}" baseline needs background rows.`, 'Load the training dataset or a prediction file, or use the "interpolate" baseline.')
  }
  const grouping = req.grouping ?? { kind: 'fixed_width', width: EXPLAIN_DEFAULTS.fixedWidth }
  if (grouping.kind === 'fixed_width') positiveInt(grouping.width, EXPLAIN_DEFAULTS.fixedWidth, 'Group width')
  if (grouping.kind === 'ranges') {
    if (!req.axis || req.axis.values.length !== nFeatures || axisKindOf(req.axis.unit).kind === 'feature_index') {
      invalid('Band groups need the recorded spectral axis and its unit.', 'Use fixed-width groups for inputs without a recorded axis unit.')
    }
    if (grouping.ranges.length < 1) invalid('No band falls inside this spectral range.', 'Use fixed-width groups.')
  }
  const nPermutations = positiveInt(req.nPermutations, EXPLAIN_DEFAULTS.nPermutations, 'Permutations')
  const seed = req.seed ?? EXPLAIN_DEFAULTS.seed
  if (!Number.isSafeInteger(seed) || seed < 0) invalid(`Seed must be a non-negative integer (got ${seed}).`)
  const maxRows = positiveInt(req.maxRows, EXPLAIN_DEFAULTS.maxRows, 'Rows to explain')
  const maxBackground = positiveInt(req.maxBackground, EXPLAIN_DEFAULTS.maxBackground, 'Background rows')
  const outputIndex = req.outputIndex ?? 0
  if (!Number.isSafeInteger(outputIndex) || outputIndex < 0) invalid(`Output index must be a non-negative integer (got ${outputIndex}).`)
  return { method, baseline, grouping, nPermutations, seed, maxRows, maxBackground, outputIndex }
}

/** Copy the selected rows (positions into `rows`) into a new row-major buffer. */
export function takeRows(rows: ExplainRows, positions: number[], nFeatures: number): { X: Float64Array; sourceIndices: number[] } {
  const X = new Float64Array(positions.length * nFeatures)
  positions.forEach((p, r) => X.set(rows.X.subarray(p * nFeatures, (p + 1) * nFeatures), r * nFeatures))
  return { X, sourceIndices: positions.map((p) => rows.sourceIndices[p]) }
}

type AxisKind = ExplanationV1['axis']['kind']

/** Normalized recorded unit, or null when unknown (never invented). */
export function axisKindOf(unit: string | null | undefined): { unit: string | null; kind: AxisKind } {
  const u = (unit ?? '').trim().toLowerCase().replace('µ', 'u').replace('μ', 'u')
  if (u === 'nm' || u === 'nanometer' || u === 'nanometers') return { unit: 'nm', kind: 'wavelength' }
  if (u === 'um' || u === 'micrometer' || u === 'micrometers') return { unit: 'um', kind: 'wavelength' }
  if (u === 'cm-1' || u === 'cm^-1' || u === '1/cm' || u === 'cm⁻¹') return { unit: 'cm-1', kind: 'wavenumber' }
  return { unit: null, kind: 'feature_index' }
}

/** The envelope axis: recorded values and unit when both are known, else feature indices + null unit. */
export function resolveExplainAxis(axis: ExplainAxis | null | undefined, nFeatures: number): ExplanationV1['axis'] {
  const known = axis && axis.values.length === nFeatures && axis.values.every(Number.isFinite) ? axisKindOf(axis.unit) : null
  if (!axis || !known || known.kind === 'feature_index') {
    return { values: Array.from({ length: nFeatures }, (_, i) => i), unit: null, kind: 'feature_index' }
  }
  return { values: [...axis.values], unit: known.unit, kind: known.kind }
}

/**
 * Map inclusive axis ranges to disjoint, nonempty half-open feature ranges (ascending
 * axis or descending axis). An overlapping range is clipped to start after the previous
 * one; a range left empty is dropped. Returns the kept ranges with their labels.
 */
export function axisRangesToFeatureRanges(
  axisValues: readonly number[],
  ranges: readonly { label: string; axisStart: number; axisEnd: number }[],
): { start: number; end: number; label: string }[] {
  const mapped = ranges.flatMap((r) => {
    const lo = Math.min(r.axisStart, r.axisEnd)
    const hi = Math.max(r.axisStart, r.axisEnd)
    let start = -1
    let end = -1
    axisValues.forEach((v, j) => {
      if (v >= lo && v <= hi) {
        if (start < 0) start = j
        end = j + 1
      }
    })
    return start < 0 ? [] : [{ start, end, label: r.label }]
  }).sort((a, b) => a.start - b.start || a.end - b.end)
  const kept: { start: number; end: number; label: string }[] = []
  for (const r of mapped) {
    const start = Math.max(r.start, kept.at(-1)?.end ?? 0)
    if (start < r.end) kept.push({ start, end: r.end, label: r.label })
  }
  return kept
}

const fmtAxis = (v: number): string => (Number.isInteger(v) ? String(v) : String(Number(v.toPrecision(6))))

/** Build the Methods grouping and the envelope group descriptors. */
export function buildGrouping(
  binding: Pick<ExplainBinding, 'groupsFixedWidth' | 'groupsFromRanges'>,
  grouping: ExplainGrouping,
  axis: ExplanationV1['axis'],
  nFeatures: number,
): { grouping: FeatureGrouping; groups: ExplanationGroup[] } {
  const describe = (start: number, end: number, source: ExplanationGroupSource, label?: string): ExplanationGroup => {
    const a = axis.values[start]
    const b = axis.values[end - 1]
    const auto = axis.kind === 'feature_index'
      ? (end - start === 1 ? `#${start}` : `#${start}–${end - 1}`)
      : (end - start === 1 ? fmtAxis(a) : `${fmtAxis(a)}–${fmtAxis(b)}`)
    return { label: label ?? auto, feature_start: start, feature_end: end, axis_start: a, axis_end: b, source }
  }
  const contiguousGroups = (fg: FeatureGrouping): { start: number; end: number }[] => {
    const spans: { start: number; end: number }[] = Array.from({ length: fg.nGroups }, () => ({ start: -1, end: -1 }))
    for (let j = 0; j < nFeatures; j++) {
      const g = fg.featureGroup[j]
      const s = spans[g]
      if (s.start < 0) s.start = j
      else if (s.end !== j) throw new Error(`Methods returned a non-contiguous group ${g}.`)
      s.end = j + 1
    }
    return spans
  }
  if (grouping.kind === 'per_feature') {
    return {
      grouping: { featureGroup: Int32Array.from({ length: nFeatures }, (_, j) => j), nGroups: nFeatures },
      groups: Array.from({ length: nFeatures }, (_, j) => describe(j, j + 1, 'per_feature')),
    }
  }
  if (grouping.kind === 'fixed_width') {
    const fg = binding.groupsFixedWidth(nFeatures, grouping.width)
    return { grouping: fg, groups: contiguousGroups(fg).map((s) => describe(s.start, s.end, 'fixed_width')) }
  }
  const ranges = axisRangesToFeatureRanges(axis.values, grouping.ranges)
  if (ranges.length === 0) invalid('No band falls inside this spectral range.', 'Use fixed-width groups.')
  const fg = binding.groupsFromRanges(nFeatures, ranges.map((r) => [r.start, r.end] as const))
  // Methods numbers named bands first, then uncovered runs. Core returns groups
  // in feature order. Use that same order for gradients, summaries and comparisons.
  const spans = contiguousGroups(fg).map((span, i) => ({ ...span, range: fg.rangeOfGroup?.[i] ?? -1 }))
    .sort((a, b) => a.start - b.start)
  const featureGroup = new Int32Array(nFeatures)
  spans.forEach(({ start, end }, i) => featureGroup.fill(i, start, end))
  return {
    grouping: { featureGroup, nGroups: spans.length, rangeOfGroup: Int32Array.from(spans, s => s.range) },
    groups: spans.map(({ start, end, range }) => range >= 0
      ? describe(start, end, 'ranges', ranges[range].label)
      : describe(start, end, 'remainder')),
  }
}

const nest3 = (a: Float64Array, d1: number, d2: number, d3: number): number[][][] =>
  Array.from({ length: d1 }, (_, i) => Array.from({ length: d2 }, (_, j) => Array.from(a.subarray((i * d2 + j) * d3, (i * d2 + j + 1) * d3))))
const nest2 = (a: Float64Array, d1: number, d2: number): number[][] =>
  Array.from({ length: d1 }, (_, i) => Array.from(a.subarray(i * d2, (i + 1) * d2)))

export interface EnvelopeContext {
  axis: ExplanationV1['axis']
  groups: ExplanationGroup[]
  featureNames: string[] | null
  sampleIndices: number[]
  rowSource: ExplainRows['source']
  outputIndex: number
  outputLabel: string | null
  summary: { meanAbs: Float64Array; meanSigned: Float64Array; meanSignedStdError?: Float64Array | null }
  settings: Record<string, number | string | boolean | null>
}

/** Wrap a Methods AttributionResult in the `nirs4all.explanation.v1` envelope. */
export function buildExplanationEnvelope(result: AttributionResult, ctx: EnvelopeContext): ExplanationV1 {
  if (ctx.sampleIndices.length !== result.nRows) throw new Error('Explained rows and their source indices differ in count.')
  if (ctx.groups.length !== result.nGroups) throw new Error('Explanation groups and attribution groups differ in count.')
  const { nRows, nGroups, nOutputs } = result
  return {
    schema: 'nirs4all.explanation.v1',
    kind: result.kind,
    engine: { ...result.engine },
    exactness: result.exactness,
    additive: result.additive,
    group_aggregation: result.groupAggregation,
    attribution_space: 'raw_input',
    output: { index: ctx.outputIndex, label: ctx.outputLabel, space: 'target' },
    axis: ctx.axis,
    feature_names: ctx.featureNames,
    groups: ctx.groups,
    rows: { count: nRows, sample_indices: [...ctx.sampleIndices], source: ctx.rowSource },
    attributions: nest3(result.attributions, nRows, nGroups, nOutputs),
    std_error: result.stdError ? nest3(result.stdError, nRows, nGroups, nOutputs) : null,
    expected_value: nest2(result.expected, nRows, nOutputs),
    prediction: nest2(result.predictions, nRows, nOutputs),
    additivity_max_abs_error: result.additivityMaxAbsError,
    settings: { ...result.settings, ...ctx.settings },
    summary: {
      output_index: ctx.outputIndex,
      mean_abs: Array.from(ctx.summary.meanAbs),
      mean_signed: Array.from(ctx.summary.meanSigned),
      mean_signed_std_error: ctx.summary.meanSignedStdError ? Array.from(ctx.summary.meanSignedStdError) : null,
    },
  }
}

/**
 * Run one explanation: validate, subsample rows and background by seed, build groups,
 * request Core attributions or run the Methods session for a gradient or adapter fit, and build the
 * envelope. All prediction columns are explained; `outputIndex` selects the summarized one.
 */
export async function runExplain(
  req: ExplainRequest,
  binding: ExplainBinding,
  predictMatrix: PredictMatrixFn,
  opts: ExplainOptions & { rawAffine?: () => Promise<RawAffineMap> } = {},
): Promise<ExplainResponse> {
  const started = Date.now()
  const s = validateExplainRequest(req)
  const p = req.nFeatures
  const axis = resolveExplainAxis(req.axis, p)
  const { grouping, groups } = buildGrouping(binding, s.grouping, axis, p)
  if (s.method === 'exact_shap' && groups.length > EXACT_SHAP_MAX_GROUPS) {
    invalid(`Exact SHAP enumerates 2^G coalitions and is limited to ${EXACT_SHAP_MAX_GROUPS} groups (this grouping has ${groups.length}).`, 'Use wider groups or permutation SHAP.')
  }
  const explained = takeRows(req.rows, backgroundRows([...req.rows.sourceIndices.keys()], s.maxRows, s.seed), p)
  const background = takeRows(req.background, backgroundRows([...req.background.sourceIndices.keys()], s.maxBackground, s.seed + 1), p)
  if (isCoreModel(req.model) && s.method !== 'gradient') {
    checkInputColumns(req.model, p, req.featureNames)
    opts.signal?.throwIfAborted()
    const method = ({
      permutation_shap: 'permutation', exact_shap: 'exact', kernel_shap: 'kernel',
      linear_shap: 'linear', occlusion: 'occlusion', lime: 'lime',
    } as const)[s.method]
    const baseline = method === 'linear' ? 'mean' : s.baseline
    // Core takes both sets of indices in one matrix. The two sources need
    // not coincide (for example test spectra against the training set).
    const n = explained.sourceIndices.length
    const bg = baseline === 'interpolate' ? 0 : background.sourceIndices.length
    const data = new Float64Array((n + bg) * p)
    data.set(explained.X)
    if (bg) data.set(background.X, n * p)
    const options: CoreOptions = {
      method, baseline, random_state: s.seed, output: s.outputIndex,
      sample_indices: [...explained.sourceIndices.keys()],
      ...(bg && { background_indices: Array.from({ length: bg }, (_, i) => n + i) }),
      ...(method === 'permutation' && { n_permutations: s.nPermutations }),
      ...(s.grouping.kind === 'ranges'
        // Unspecified columns become singletons in Core. Pass the entire Methods partition.
        ? { group_ranges: groups.map(g => [g.feature_start, g.feature_end] as const) }
        : { group_width: s.grouping.kind === 'per_feature' ? 1 : s.grouping.width }),
      visualizations: ['spectral'],
    }
    const total = estimateEvaluations({ ...s, baseline, nRows: n, nBackground: bg, nGroups: groups.length, nFeatures: p })
    opts.onProgress?.({ done: 0, total })
    opts.signal?.throwIfAborted()
    const answer = await explain(await load_model(req.model.state.core), { data, rows: n + bg, cols: p }, options)
    opts.signal?.throwIfAborted()
    if (!answer.attributions || answer.groups.length !== groups.length) throw new Error('Core returned incomplete attribution groups.')
    const envelope = answer as unknown as ExplanationV1
    envelope.axis = axis
    if (envelope.groups.some((g, i) => g.feature_start !== groups[i].feature_start || g.feature_end !== groups[i].feature_end)) {
      throw new Error('Core returned a different band grouping.')
    }
    envelope.groups = groups
    envelope.output.label = req.outputLabel ?? envelope.output.label
    envelope.rows = { count: n, sample_indices: explained.sourceIndices, source: req.rows.source }
    envelope.feature_names = req.model.features?.names ?? req.featureNames ?? null
    Object.assign(envelope.settings, { background_source: req.background.source, grouping: s.grouping.kind,
      max_rows: s.maxRows, n_candidate_rows: req.rows.nRows, group_ranges_source: s.grouping.kind === 'ranges' ? s.grouping.source ?? null : null })
    if (envelope.std_error && !envelope.summary.mean_signed_std_error) {
      // The inspector also displays the standard error of the signed mean.
      const summary = binding.summarizeAttributions({
        nRows: n, nGroups: groups.length, nOutputs: envelope.prediction[0].length,
        attributions: Float64Array.from(envelope.attributions.flat(2)),
        stdError: Float64Array.from(envelope.std_error.flat(2)),
      } as AttributionResult, s.outputIndex)
      if (summary.meanSignedStdError) envelope.summary.mean_signed_std_error = Array.from(summary.meanSignedStdError)
    }
    if (answer.settings.evaluations == null) envelope.settings.estimated_evaluations = total
    opts.onProgress?.({ done: total, total })
    return { envelope, explainedX: explained.X, evaluations: answer.settings.evaluations ?? total, elapsedMs: Date.now() - started }
  }
  let nOutputs: number | null = null
  const predictBatch = async (rows: Float64Array, nRows: number, nFeatures: number): Promise<Float64Array> => {
    const pred = await predictMatrix(rows, nRows, nFeatures)
    if (pred.rows !== nRows || pred.data.length !== nRows * pred.cols || pred.cols < 1) {
      throw new Error(`The model returned ${pred.rows} x ${pred.cols} predictions for ${nRows} rows.`)
    }
    if (nOutputs === null) {
      nOutputs = pred.cols
      if (s.outputIndex >= nOutputs) invalid(`Output index ${s.outputIndex} is outside the model's ${nOutputs} outputs.`)
    } else if (pred.cols !== nOutputs) {
      throw new Error('The model changed its output width between prediction batches.')
    }
    return pred.data
  }
  const nExplained = explained.sourceIndices.length
  const nBackground = background.sourceIndices.length
  // Both reference-based local methods measure from the background mean (Methods `mean` fill).
  const usesMeanReference = s.method === 'gradient' || s.method === 'linear_shap'
  const baseline = usesMeanReference ? 'mean' : s.baseline
  const result = s.method === 'linear_shap'
    ? await linearShapOf(binding, opts.rawAffine, explained.X, nExplained, background.X, nBackground, p, grouping)
    : await binding.explainModel({
    X: { data: explained.X, rows: nExplained, cols: p },
    ...(nBackground > 0 && baseline !== 'interpolate' ? { background: { data: background.X, rows: nBackground, cols: p } } : {}),
    grouping,
    predictBatch,
    options: { method: s.method as Exclude<ExplainMethod, 'linear_shap'>, baseline, nPermutations: s.nPermutations, seed: s.seed },
    onProgress: opts.onProgress ? (done, total) => opts.onProgress?.({ done, total }) : undefined,
    signal: opts.signal,
  })
  if (s.outputIndex >= result.nOutputs) invalid(`Output index ${s.outputIndex} is outside the model's ${result.nOutputs} outputs.`)
  const summary = binding.summarizeAttributions(result, s.outputIndex)
  const envelope = buildExplanationEnvelope(result, {
    axis,
    groups,
    featureNames: req.model.features?.names ?? req.featureNames ?? null,
    sampleIndices: explained.sourceIndices,
    rowSource: req.rows.source,
    outputIndex: s.outputIndex,
    outputLabel: req.outputLabel ?? null,
    summary,
    settings: {
      baseline,
      n_background: baseline === 'interpolate' ? 0 : nBackground,
      background_source: req.background.source,
      n_permutations: s.nPermutations,
      seed: s.seed,
      grouping: s.grouping.kind,
      group_width: s.grouping.kind === 'fixed_width' ? s.grouping.width : null,
      group_ranges_source: s.grouping.kind === 'ranges' ? s.grouping.source ?? null : null,
      max_rows: s.maxRows,
      n_candidate_rows: req.rows.nRows,
      evaluations: result.evaluations,
    },
  })
  const gradient = result.meanGradient
  const profile = s.method === 'gradient' && gradient
    ? meanGradientProfile(gradient, result, envelope, req, nExplained)
    : undefined
  return { envelope, explainedX: explained.X, evaluations: result.evaluations, ...(profile ? { profile } : {}), elapsedMs: Date.now() - started }
}

async function linearShapOf(
  binding: ExplainBinding,
  rawAffine: (() => Promise<RawAffineMap>) | undefined,
  X: Float64Array, nRows: number, B: Float64Array, nBackground: number, p: number,
  grouping: FeatureGrouping,
): Promise<AttributionResult> {
  if (!rawAffine) {
    throw explainRefusal('Linear SHAP needs the raw-space coefficients of an affine native pipeline.', 'Use permutation SHAP or the local gradient explainer.', 'raw_affine_coefficients')
  }
  const affine = await rawAffine()
  // The reference is the background column mean exactly as the session's `mean` fill builds it.
  const ref = binding.perturbRows({
    X: { data: X.subarray(0, p), rows: 1, cols: p },
    background: { data: B, rows: nBackground, cols: p },
    grouping,
    absentGroups: Array.from({ length: grouping.nGroups }, (_, g) => g),
    baseline: 'mean',
  })
  return binding.linearShap({
    X: { data: X, rows: nRows, cols: p },
    coefficients: affine.coefficients,
    intercept: affine.intercept,
    reference: Float64Array.from(ref.data.subarray(0, p)),
    grouping,
  })
}

/** Wrap the session's mean per-row gradient (raw space) as a global importance profile. */
function meanGradientProfile(meanGradient: Float64Array, result: AttributionResult, env: ExplanationV1, req: ExplainRequest, nRows: number): ImportanceProfileV1 {
  const q = result.nOutputs
  const out = env.output.index
  return {
    schema: 'nirs4all.importance_profile.v1',
    kind: 'mean_local_gradient',
    scope: 'global',
    space: 'raw_input',
    exactness: 'local_mean',
    signed: true,
    component: null,
    output: { index: out, label: env.output.label, space: 'target' },
    axis: { ...env.axis },
    values: Array.from({ length: result.nFeatures }, (_, j) => meanGradient[j * q + out]),
    rows: { count: nRows, source: req.rows.source },
    model: { method_id: req.model.dsl.model?.type ?? 'pipeline', n_components: null },
    // Filled by the engine from the native pipeline when it has one; unknown otherwise.
    preprocessing: { steps: req.model.dsl.steps.map((st) => st.type), affine: false, column_aligned: false },
    engine: { ...result.engine },
    settings: { ...result.settings, reference: 'background_mean' },
  }
}
