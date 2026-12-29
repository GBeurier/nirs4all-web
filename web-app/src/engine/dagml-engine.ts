import { isFitRefusal } from './fit-refusal'
import { nativePlanForVariant } from './native-plan'
// DagMlEngine — the real WASM coordinator path. dag-ml's SequentialScheduler
// (compiled to WASM) executes the cross-validation: it owns the fold loop, the
// leakage-safe OOF assembly (by sampleId) and lineage, and invokes a JS
// controller per fold that runs the actual preprocessing + PLS via libn4m WASM.
// REFIT and PREDICT use native packages with a browser-owned composite sidecar. Compatibility
// degrades exist only in the explicit transitional profile; strict-wasm fails closed.
import { loadLibn4mBackend } from './backends'
import { isMlJsModelType, loadMlJsBackend } from './mljs-backend'
import { create_dag_ml_model_manifest, create_dag_ml_node_result } from './nirs4all-core'
import { activeOrGenerator, compileWithDagMl, dagMlAvailable, dagMlRtSmokeForcedFailure, expandGeneratorVariants, hasUnsupportedGenerator, loadDagMl, toCompatDsl, type DagMlMod } from './dagml'
import { materializeViaProvider } from './dagml-data'
import {
  compositeModelPlan, OWNER, PHYSICAL_CLASSIFICATION_REFUSAL, PHYSICAL_SAMPLE_POLICY, physicalShapePlan, predictionResult, refitWithDagMl, replayWithDagMl,
  requireObservationScoringRuntime, sameJson, validateCarrierBinding, type NativeRefitState, type PhysicalSampleScore, type RegressionReport, type SampleBlock,
} from './dagml-refit'
import { buildNativeFolds, expandFoldRows, handlesOf, nonAugmentedScoreRows, validatePartitionGroups } from './grouped-cv'
import { physicalIdentity, type PhysicalIdentity } from './relations'
import { applySplit, isSplitType } from './split'
import type { Fold } from './kfold'
import { missingTargetCount, missingTargetMessage, testRowsOf, trainRowsOf } from './partition'
import { datasetFeatureIdentity } from './feature-identity'
import type { Mat } from './algo/linalg'
import {
  classInfo,
  decodeRows,
  exportPipeline,
  type FittedState,
  type ModelBackend,
  runGeneratorOr,
  scoreNode,
  trainAndPredict,
} from './orchestrate'
import { makeRtError, type RtError, RtErrorException, rtErrorFromUnknown } from './rt'
import type { Engine, ExportOptions, FittedPipeline, MaterializedDataset, ParamSweep, PipelineDSL, PredRow, PredictResult, RawObservationBlock, RawObservationEvidence, RunOptions, RunResult, ScoreContext, ScoreNode } from './types'
import { buildWebRuntimeProfile, type WebRuntimePolicy, type WebRuntimeProfile, webRuntimePolicy } from './web-profile'

const MODEL_CONTROLLER = 'controller:model'

function modelManifest(dagml: Awaited<ReturnType<typeof loadDagMl>>) {
  return [create_dag_ml_model_manifest({
    dag_ml: dagml,
    controller_id: MODEL_CONTROLLER,
    controller_version: '0.1.0',
  })]
}

const matToRows = (m: Mat): number[][] => {
  const out: number[][] = []
  for (let i = 0; i < m.rows; i++) out.push(Array.from(m.data.subarray(i * m.cols, (i + 1) * m.cols)))
  return out
}

// --- variant plumbing (dag-ml is authoritative for enumeration + selection) ---
type ParamOverride = { node_id: string; params: Record<string, unknown> }
type VariantChoice = { label: string; value?: unknown; param_overrides: ParamOverride[] }
type VariantPlan = { variant_id: string; choices: Record<string, VariantChoice>; fingerprint: string; seed?: number }

/**
 * Map a web-app element (a preprocessing step, by index, or the model) to the
 * compat node_id dag-ml mints for it. dag-ml's compat importer mints one id per
 * operator step from a SINGLE `node_counter` (dsl.rs `next_node_id` / 2486–2490),
 * advancing it for EVERY operator step — including bare string sugar like `"SNV"`
 * / `"MSC"`, which still lowers to a `transform:compat.N` Transform step
 * (dsl.rs:1120–1141 String branch → `compat_operator_step` → `next_node_id`). The
 * prefix is keyword-derived (`transform` for preprocessing, `model` for the
 * model — dsl.rs `compat_node_prefix`/2806) but the counter is shared, so the
 * model's id is `model:compat.<#preprocessing-steps>`. We must mirror that count
 * EXACTLY (every step, bare or not) or a sweep on a step after a bare SNV/MSC
 * would target the wrong node when overrides are applied back.
 */
export function compatNodeIds(dsl: PipelineDSL): { stepIds: string[]; modelId: string } {
  let k = 0
  const stepIds = dsl.steps.map(() => `transform:compat.${k++}`)
  return { stepIds, modelId: `model:compat.${k}` }
}

/** Apply a variant's param_overrides → a new effective PipelineDSL (deep-ish copy of the touched params). */
function effectiveDsl(dsl: PipelineDSL, variant: VariantPlan): PipelineDSL {
  const overrides = new Map<string, Record<string, unknown>>()
  for (const choice of Object.values(variant.choices)) {
    for (const ov of choice.param_overrides) {
      overrides.set(ov.node_id, { ...(overrides.get(ov.node_id) ?? {}), ...ov.params })
    }
  }
  if (overrides.size === 0) return dsl
  const { stepIds, modelId } = compatNodeIds(dsl)
  const steps = dsl.steps.map((s, i) => {
    const ov = stepIds[i] ? overrides.get(stepIds[i]) : undefined
    return ov ? { ...s, params: { ...s.params, ...ov } } : s
  })
  const mOv = dsl.model && overrides.get(modelId)
  const model = dsl.model && mOv ? { ...dsl.model, params: { ...dsl.model.params, ...mOv } } : dsl.model
  return { ...dsl, steps, model }
}

/** Human-readable label for a variant from its param overrides (e.g. "n_components=5"). */
function variantLabel(variant: VariantPlan): string {
  const parts: string[] = []
  for (const choice of Object.values(variant.choices)) {
    for (const ov of choice.param_overrides) {
      for (const [param, val] of Object.entries(ov.params)) parts.push(`${param}=${Array.isArray(val) ? `[${val.length}]` : String(val)}`)
    }
  }
  return parts.length ? parts.join(' · ') : variant.variant_id.replace(/^variant:/, '')
}

/** Materialize a single-param sweep to its concrete value list. */
function sweepValues(sweep: ParamSweep): (number | string | boolean)[] {
  if (sweep.type === 'or') return sweep.choices ?? []
  const { from, to } = sweep
  if (from === undefined || to === undefined) return []
  if (sweep.type === 'log_range') {
    const count = Math.max(2, sweep.count ?? 5)
    if (from <= 0 || to <= 0) return []
    const ratio = Math.pow(to / from, 1 / (count - 1))
    return Array.from({ length: count }, (_, i) => Number((from * Math.pow(ratio, i)).toPrecision(6)))
  }
  const step = sweep.step && sweep.step > 0 ? sweep.step : 1
  const vals: number[] = []
  for (let v = from; v <= to + 1e-9; v += step) vals.push(Number(v.toFixed(10)))
  return vals
}

/**
 * Host-side enumeration of the per-param sweep grid for a MULTI-NODE pipeline
 * (preprocessing + model), which dag-ml's in-browser scheduler can't plan (no
 * per-node controller registered). Mirrors dag-ml's cartesian/zip + max_variants
 * semantics, and keys each variant's param_overrides by the SAME compat node_ids
 * effectiveDsl/variantLabel use — so the rest of the variant machinery (effective
 * DSL, labels, dag-ml selection) is unchanged. Model-only pipelines still go
 * through dag-ml's own build_execution_plan_json. Returns the base variant when
 * there are no sweeps.
 */
function expandSweepVariants(dsl: PipelineDSL): VariantPlan[] {
  const { stepIds, modelId } = compatNodeIds(dsl)
  type Dim = { nodeId: string; param: string; values: (number | string | boolean)[] }
  const dims: Dim[] = []
  const collect = (sweeps: Record<string, ParamSweep> | undefined, nodeId: string) => {
    if (!sweeps) return
    for (const [param, sweep] of Object.entries(sweeps)) {
      const values = sweepValues(sweep)
      if (values.length > 0) dims.push({ nodeId, param, values })
    }
  }
  dsl.steps.forEach((s, i) => collect(s.sweeps, stepIds[i]))
  if (dsl.model) collect(dsl.model.sweeps, modelId)
  if (dims.length === 0) return [{ variant_id: 'variant:base', choices: {}, fingerprint: 'base' }]

  const cap = Math.max(1, dsl.generation?.maxVariants ?? 64)
  let combos: number[][]
  if (dsl.generation?.strategy === 'zip') {
    const len = Math.max(...dims.map((d) => d.values.length))
    combos = []
    for (let i = 0; i < len && combos.length < cap; i++) combos.push(dims.map((d) => Math.min(i, d.values.length - 1)))
  } else {
    let acc: number[][] = [[]]
    for (const d of dims) {
      const next: number[][] = []
      for (const c of acc) {
        for (let vi = 0; vi < d.values.length; vi++) {
          if (next.length >= cap) break
          next.push([...c, vi])
        }
      }
      acc = next
    }
    combos = acc.slice(0, cap)
  }

  return combos.map((combo, vi) => {
    const choices: Record<string, VariantChoice> = {}
    combo.forEach((valIdx, di) => {
      const d = dims[di]
      const value = d.values[valIdx]
      choices[`dim${di}`] = { label: `${d.param}=${value}`, param_overrides: [{ node_id: d.nodeId, params: { [d.param]: value } }] }
    })
    return { variant_id: `variant:${vi}`, choices, fingerprint: `sweep:${vi}` }
  })
}

// The explain verbs are hosted by MainEngine over every predict dispatch, not by this sub-engine.
export class DagMlEngine implements Omit<Engine, 'explain' | 'explainBatch' | 'importance' | 'compareProfiles' | 'baselinePreview'> {
  readonly name = 'dag-ml-wasm'
  private readonly policy: WebRuntimePolicy

  constructor(opts: { profile?: WebRuntimeProfile } = {}) {
    this.policy = webRuntimePolicy(opts.profile ?? buildWebRuntimeProfile())
  }

  async run(ds: MaterializedDataset, dsl: PipelineDSL, opts: RunOptions = {}): Promise<RunResult> {
    if (this.policy.schedulerFallback === 'forbid' && opts.allowFallback === true) {
      throw new RtErrorException(makeRtError({
        verb: 'run',
        cause: 'invalid_request',
        message: 'The strict Web profile forbids runtime fallback requests.',
        mitigation: 'Remove allowFallback, or use the explicitly transitional development profile.',
      }))
    }
    // A model is mandatory to score/refit — refuse early with a clear message
    // (the editor guards too, but the engine is the authoritative gate).
    if (!dsl.model) throw new Error('This pipeline has no model — add a model to run / score.')
    // Cartesian / multiple OR generators are not schedulable yet — clear guard.
    if (hasUnsupportedGenerator(dsl)) {
      throw new Error('Only one generator (OR or Cartesian) per pipeline is executable — merge the generators into one.')
    }
    const backend = isMlJsModelType(dsl.model.type) ? await loadMlJsBackend() : await loadLibn4mBackend()
    // GENERATOR: OR — expand the alternatives into candidate pipelines, run each
    // through the normal dag-ml CV path, and let dag-ml SELECT the best (reuses the
    // existing per-variant FIT_CV + select_candidates_json machinery).
    const gen = activeOrGenerator(dsl)
    if (gen) {
      if (!dsl.cv && expandGeneratorVariants(dsl).length > 1) throw new Error('Choosing between alternatives needs cross-validation: without it, the choice would read the test rows. Turn cross-validation on, or keep one alternative.')
      const dagml = await loadDagMl()
      const minimize = ds.taskType === 'regression'
      const metric: RunResult['scoreMetric'] = minimize ? 'rmse' : 'accuracy'
      return runGeneratorOr(
        dsl,
        expandGeneratorVariants(dsl),
        metric,
        minimize,
        (candidate, onProgress) => this.runViaDagMl(ds, candidate, { ...opts, onProgress }, backend),
        async (ranked) => {
          const policy = { id: 'sel:n4a-gen', metric: { name: metric, objective: minimize ? 'minimize' : 'maximize' } }
          const candidates = ranked.map((r) => ({ candidate_id: r.id, metrics: { [metric]: r.metric } }))
          const decision = JSON.parse(dagml.select_candidates_json(JSON.stringify(policy), JSON.stringify(candidates), undefined)) as { selected_candidate_id: string }
          return decision.selected_candidate_id
        },
        opts.onProgress,
      )
    }
    // Served path REQUIRES libn4m + dag-ml — no silent shadow engine. Both the
    // numerics (libn4m) and the orchestration/folds (dag-ml) are authoritative;
    // any failure surfaces to the UI rather than quietly rebuilding folds in TS
    // (kfold.ts is strictly the offline file:// fallback, via MainEngine).
    return this.runViaDagMl(ds, dsl, opts, backend)
  }

  private async runViaDagMl(ds: MaterializedDataset, dsl: PipelineDSL, opts: RunOptions, backend: ModelBackend): Promise<RunResult> {
    const { onProgress: onP, signal } = opts
    const task = ds.taskType
    // B-018: collect typed runtime diagnostics. Any degrade from the native dag-ml
    // scheduler to the libn4m fold chain records an RtError here (and flips
    // `schedulerFallback`) so the returned RunResult is never a silent "success".
    // Fallback is opt-in: omitted/false throws instead of degrading.
    const diagnostics: RtError[] = []
    let schedulerFallback = false

    // --- dag-ml-data: materialize X/y through the provider (the data-contract layer)
    // FIRST, so the run — and the class vocabulary below — is derived from the exact
    // feature/target blocks the provider serves (by sampleId). Degrade visibly
    // (recorded in lineage) if the provider is unavailable.
    let dataProvider: { layer: string; status: string; fingerprints?: { schema: string; plan: string; relation: string | null }; representation?: string; version?: string; error?: string } = {
      layer: 'dag-ml-data',
      status: 'unavailable',
    }
    // Physical-sample identity refusals (one sample never trained on and held out; one
    // target per physical sample) are data errors, reported before any provider work.
    physicalIdentity(ds)
    let servedEnvelope: string | undefined
    try {
      onP?.({ phase: 'preprocess', pct: 1, message: 'materializing via dag-ml-data' })
      const served = await materializeViaProvider(ds)
      ds = { ...ds, X: served.X, y: served.y }
      servedEnvelope = served.envelopeJson
      dataProvider = { layer: 'dag-ml-data', status: 'materialized', fingerprints: served.fingerprints, representation: served.outputRepresentation, version: served.version }
      onP?.({ phase: 'preprocess', pct: 5, message: `dag-ml-data ok — ${ds.nSamples}×${ds.nFeatures}` })
    } catch (e) {
      dataProvider = { layer: 'dag-ml-data', status: 'unavailable', error: e instanceof Error ? e.message : String(e) }
      if (this.policy.providerMatrixFallback === 'forbid') {
        throw new RtErrorException(rtErrorFromUnknown('run', e, {
          cause: 'unavailable_backend',
          message: 'The strict Web profile requires dag-ml-data materialization; provider failure cannot degrade to caller-supplied matrices.',
          mitigation: 'Restore the staged dag-ml-data WASM provider and retry.',
        }))
      }
      onP?.({ phase: 'preprocess', pct: 5, message: 'dag-ml-data unavailable — using in-memory matrices' })
      console.warn('[dag-ml-data] provider unavailable, using in-memory matrices:', e)
    }

    // --- SPLIT (optional, the FIRST split): a split operator computes train/test
    // in libn4m and OVERRIDES ds.partitions before CV. dag-ml then builds the CV
    // fold_set over the resulting train rows; the test rows are held out of CV
    // and scored by the refit. Runs before classInfo so the class vocab is the
    // same regardless of split. ---
    if (dsl.split && isSplitType(dsl.split.type)) {
      if (ds.groupIds || ds.originIds?.some((id) => id !== null)) throw new Error('A row-wise split cannot override declared groups/origins. Supply an explicit group-safe Train/Test partition.')
      if (physicalIdentity(ds).repeated) throw new Error('A row-wise split cannot separate the repeated scans of one physical sample. Supply an explicit sample-safe Train/Test partition.')
      onP?.({ phase: 'preprocess', pct: 7, message: `splitting via ${dsl.split.type}` })
      ds = await applySplit(ds, dsl.split)
      const nTrain = trainRowsOf(ds).length
      const nTest = testRowsOf(ds).length
      onP?.({ phase: 'preprocess', pct: 9, message: `split → train ${nTrain} / test ${nTest}` })
    }

    validatePartitionGroups(ds)
    // A run fits on the train partition only. A view left with held-out test rows and no train row
    // (e.g. every train sample removed for missing spectral values) is refused: test rows are never fitted on.
    if (ds.partitions.includes('test') && !ds.partitions.includes('train')) {
      throw new Error('This run has no train sample left, only held-out test samples, and test samples are never used for fitting. Check the run settings: choose another target, or replace the missing spectral values instead of removing the samples.')
    }
    // Rows whose target is missing never enter FIT, CV or scoring (trainRowsOf /
    // testRowsOf); the run states how many were left out.
    const missingTargets = missingTargetCount(ds)
    if (missingTargets) onP?.({ phase: 'preprocess', pct: 9, message: missingTargetMessage(missingTargets) })
    const { classNames, classIdx } = classInfo(ds)
    if (task === 'regression' && !trainRowsOf(ds).some((i) => Number.isFinite(ds.y[i]))) {
      throw new Error('No numeric targets in the training data.')
    }
    if (task !== 'regression' && classNames.length < 2) throw new Error('Classification needs ≥2 classes.')

    const dagml = await loadDagMl()
    const identity = physicalIdentity(ds)
    // Repeated scans of one physical sample: the whole run is native over physical samples.
    if (identity.repeated) return this.runPhysicalSampleViaDagMl(ds, dsl, opts, backend, dagml, identity, servedEnvelope, dataProvider, missingTargets)
    // One observation per physical sample (or the positional independent-row profile):
    // p{k} handles map 1:1 to rows; scores remain the existing host row metrics.
    // Each scored row is one observation; it is one known physical sample only when a sample id
    // or a repetition column keys it. The positional row profile states no physical count.
    const p1Context = (rows: number): ScoreContext => identity.physicalKey === 'row'
      ? { unit: 'observation', identityBasis: identity.basis, physicalKey: 'row', nObservations: rows, nPhysicalSamples: null, aggregation: 'host-rows' }
      : { unit: 'sample', identityBasis: identity.basis, physicalKey: identity.physicalKey, nObservations: rows, nPhysicalSamples: rows, aggregation: 'host-rows' }

    // --- CV is OPTIONAL: with no `pipeline.cv` the run is REFIT-ONLY. We still
    // compile the DSL through dag-ml (lineage / "compiled by dag-ml" badge) but
    // skip the FIT_CV fold loop, variant sweep and SELECT entirely: there is no CV
    // to evaluate variants against. The pipeline is fit on the full train rows and
    // scored on the held-out test partition (or train if none) via libn4m. ---
    if (!dsl.cv) {
      const trainIdxForMsg = trainRowsOf(ds)
      onP?.({ phase: 'refit', pct: 10, message: `fitting on ${trainIdxForMsg.length} samples — no CV` })
      const lineage = await compileWithDagMl(dsl)
      const trainIdx = trainIdxForMsg
      const testIdx = testRowsOf(ds)
      const scoreIdx = nonAugmentedScoreRows(ds, testIdx.length > 0 ? testIdx : trainIdx)
      const { pred: refitPred, fitted, packageFingerprint } = await refitWithDagMl(ds, dsl, backend, trainIdx, scoreIdx, signal)
      const refitRows = decodeRows(ds, classNames, classIdx, refitPred, scoreIdx)
      const refitNode = scoreNode('refit', testIdx.length > 0 ? 'Refit · test' : 'Refit · train', 'refit', refitRows, task, classNames, p1Context(refitRows.length))
      onP?.({ phase: 'done', pct: 100 })
      const scoreMetric: RunResult['scoreMetric'] = task === 'regression' ? 'rmse' : 'accuracy'

      return {
        id: `run-${Date.now().toString(36)}`,
        pipelineName: dsl.name,
        taskType: task,
        targetName: ds.targetName,
        refit: refitNode,
        folds: [],
        seed: 0,
        engine: 'dag-ml-wasm + libn4m',
        scoreMetric,
        lineage: { engine: 'dag-ml-wasm', compiled: lineage.compiled, executed: true, phase: 'REFIT+PREDICT', controllerProfile: 'browser-composite-host-sidecar-v1', packageFingerprint, version: lineage.version, dataProvider },
        model: fitted,
        createdAt: new Date().toISOString(),
        ...(missingTargets ? { missingTargets } : {}),
      }
    }

    // --- dag-ml builds the CV fold_set (the SECOND split, over the train rows).
    // KFold for regression, stratified K-fold for classification — both OOF-safe
    // (each sample validated exactly once). The host no longer builds folds itself. ---
    // `dsl.cv` is guaranteed present here (the refit-only path returned above).
    const cv = dsl.cv
    const trainUniverse = trainRowsOf(ds)
    if (trainUniverse.length < 2) throw new Error('Cross-validation needs at least 2 training samples.')
    // dag-ml SampleId only allows [A-Za-z0-9_-.:]; original sample ids can contain
    // '#' or other characters, so dag-ml addresses the physical-sample handle p{k}
    // (one row each in this profile) and maps back through the exact handle table.
    // Original ds.sampleIds stay for the UI and exports.
    const dagId = (row: number) => identity.sampleHandle[row]
    const rowOfDagId = (id: string) => identity.rowsOf.get(id)?.[0] ?? -1
    const nSplits = Math.max(2, Math.min(cv.folds, trainUniverse.length))
    const foldSet = buildNativeFolds(dagml, ds, cv, trainUniverse)
    const folds = foldSet.folds
    const toIdx = (ids: string[]) => ids.map(rowOfDagId).filter((v) => Number.isInteger(v) && v >= 0)
    const foldByDagId = new Map(folds.map((f) => [f.fold_id, { trainIdx: toIdx(f.train_sample_ids), valIdx: toIdx(f.validation_sample_ids) }]))

    // --- dag-ml compiles the pipeline DSL → graph + campaign + generation ---
    const compatDsl = toCompatDsl(dsl)
    const artifact = JSON.parse(dagml.compile_pipeline_dsl_artifact_json(JSON.stringify(compatDsl)))
    const graph = artifact.graph
    const campaign = artifact.campaign_template
    campaign.split_invocation.fold_set = foldSet
    campaign.root_seed = cv.seed
    const manifestsJson = JSON.stringify(modelManifest(dagml))

    // --- dag-ml enumerates the variant set (cartesian/zip, max_variants-capped,
    // deterministic + fingerprinted). The host never expands variants itself; we
    // only read the materialized ExecutionPlan.variants[]. ---
    const baseVariant: VariantPlan = { variant_id: 'variant:base', choices: {}, fingerprint: 'base' }
    // A multi-node graph (preprocessing steps and/or fusion DAG containers) is NOT
    // schedulable by dag-ml's WASM scheduler in-browser (no per-node controller),
    // and dag-ml's own legacy PLS fast-path can HANG on it — so for a single-variant
    // multi-node pipeline we skip both build_execution_plan_json AND the scheduler,
    // and run dag-ml's folds through the leakage-honest libn4m chain below. The
    // scheduler is reserved for model-only (single-node) graphs, which it runs cleanly.
    const multiNodeGraph = dsl.steps.length > 0 || (dsl.containers?.some((c) => c.container !== 'generator' && c.branches.length >= 2) ?? false) || !!dsl.branch
    let nativePlanJson: string | undefined
    let variants: VariantPlan[]
    if (multiNodeGraph) {
      // dag-ml can't plan a multi-node graph in-browser (no per-node controller is
      // registered for the preprocessing transform nodes), so enumerate the
      // per-param sweep grid host-side; each variant runs through the leakage-honest
      // libn4m chain over dag-ml's folds below. (Generator-OR alternatives are
      // already folded into `steps` by run() before we reach here.)
      variants = expandSweepVariants(dsl)
    } else {
      // Model-only graph: dag-ml enumerates the variant set and the scheduler runs it.
      try {
        const forcedPlanningFailure = dagMlRtSmokeForcedFailure('planning')
        if (forcedPlanningFailure) throw forcedPlanningFailure
        nativePlanJson = dagml.build_execution_plan_json('plan:n4a', JSON.stringify(graph), JSON.stringify(campaign), manifestsJson)
        const plan = JSON.parse(nativePlanJson) as { variants: VariantPlan[] }
        variants = plan.variants.length ? plan.variants : [baseVariant]
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        // max_variants cap → friendly guard, not a thrown stack.
        if (/max_variants|exceed/i.test(msg)) {
          throw new Error('Too many variants for the configured cap — lower a sweep range or raise the variant cap.')
        }
        // A model-only graph always has the model controller registered, so a
        // planning failure here is unexpected; fall back to the base variant rather
        // than dropping a configured search or throwing a raw stack — but record it
        // (B-018) since the configured variant search is silently dropped otherwise.
        if (/no controller registered|planning failed|planning_failed/i.test(msg)) {
          const canFallback = this.policy.schedulerFallback !== 'forbid' && opts.allowFallback === true
          const rtError = rtErrorFromUnknown('run', err, {
            cause: 'unsupported_shape',
            message: canFallback
              ? 'dag-ml could not plan the variant search; ran the base variant only.'
              : 'dag-ml could not plan the variant search; the run stopped.',
            mitigation: canFallback
              ? 'The configured sweep was skipped. Simplify the model parameters, or report this graph shape as unschedulable.'
              : 'Simplify the model parameters, or report this graph shape as unschedulable.',
            detail: msg,
          })
          if (!canFallback) throw new RtErrorException(rtError)
          diagnostics.push(rtError)
          variants = [baseVariant]
        } else {
          throw err
        }
      }
    }
    const multiVariant = variants.length > 1

    // --- ONE FIT_CV campaign over ALL variants × the SAME fold_set. dag-ml's
    // scheduler (runtime.rs execute_campaign_phase / 3388) loops every plan.variant
    // and every fold itself, overlaying each variant's param_overrides onto
    // task.node_plan.params and stamping task.variant_id. The JS controller is
    // invoked once per (variant, node, fold); it reads that task's variant_id +
    // fold_id, fits the variant's effective DSL on the fold's TRAIN rows, and
    // returns OOF for the fold's VALIDATION rows. We must NOT re-loop variants in
    // the host (that ran the full plan once per outer variant → OOF duplicated
    // ×variantCount). Results are bucketed back BY variant_id, so each variant's
    // OOF has exactly the validation rows of the fold_set (≈ nSamples), once. ---
    const baseDslByVariant = new Map(variants.map((v) => [v.variant_id, effectiveDsl(dsl, v)]))
    const dslForVariantId = (vid: string | null): PipelineDSL =>
      (vid ? baseDslByVariant.get(vid) : undefined) ?? baseDslByVariant.get(variants[0].variant_id) ?? dsl
    const foldIndexById = new Map(folds.map((f, i) => [f.fold_id, i]))
    const variantIndexById = new Map(variants.map((v, i) => [v.variant_id, i]))
    // per variant_id → per-fold accumulated OOF rows
    const foldRowsByVariant = new Map<string, PredRow[][]>(variants.map((v) => [v.variant_id, folds.map(() => [] as PredRow[])]))

    onP?.({ phase: 'fit_cv', pct: 10, message: `building ${nSplits}-fold CV over ${trainUniverse.length} samples` })
    const scoreMetric: RunResult['scoreMetric'] = task === 'regression' ? 'rmse' : 'accuracy'

    let foldsDone = 0
    const totalFoldCalls = folds.length * variants.length
    let controllerError: unknown
    const invoke = (_controllerId: string, taskJson: string): string => {
      if (signal?.aborted) throw new DOMException('Run cancelled', 'AbortError')
      const t = JSON.parse(taskJson)
      const fold = t.fold_id ? foldByDagId.get(t.fold_id) : null
      const valIdx = fold ? fold.valIdx : []
      const trainIdx = fold ? fold.trainIdx : trainUniverse
      // Progress: pct reflects COMPLETED work (this task is only starting), and
      // the label names the task from its OWN ids — scheduler call order is the
      // scheduler's business, never assume variant-outer/fold-inner.
      foldsDone++
      const foldPct = 12 + Math.round((64 * (foldsDone - 1)) / totalFoldCalls)
      const foldNo = t.fold_id != null ? foldIndexById.get(t.fold_id) : undefined
      const vNo = t.variant_id != null ? variantIndexById.get(t.variant_id) : undefined
      const foldLabel =
        foldNo === undefined
          ? `task ${foldsDone}/${totalFoldCalls}`
          : multiVariant && vNo !== undefined
            ? `fold ${foldNo + 1}/${folds.length} · variant ${vNo + 1}/${variants.length}`
            : `fold ${foldNo + 1}/${folds.length}`
      onP?.({ phase: 'fit_cv', pct: Math.min(foldPct, 76), message: foldLabel, ...(multiVariant && vNo !== undefined ? { variant: { index: vNo + 1, total: variants.length } } : {}) })
      // Fit THIS task's variant (by id): use the variant's effective DSL so the
      // overlaid model/preprocessing params drive libn4m. (dag-ml also overlays the
      // params onto np.params; we re-derive from the variant id for parity with the
      // refit + the preprocessing nodes, which the model-only task does not carry.)
      const vDsl = dslForVariantId(t.variant_id ?? null)
      let pred: Mat
      try {
        pred = trainAndPredict(ds, vDsl, backend, trainIdx, valIdx).pred
      } catch (error) {
        // WASM wraps callback exceptions in a JSON diagnostic. Preserve the
        // original model error so its actionable message survives the boundary.
        controllerError = error
        throw error
      }
      const valSampleIds = valIdx.map(dagId)
      const result = create_dag_ml_node_result(t, {
        sample_ids: valSampleIds,
        values: matToRows(pred),
        target_names: task === 'regression' ? [ds.targetName] : classNames,
      })
      return JSON.stringify(result)
    }

    type ResultBlock = { partition: string; fold_id: string | null; sample_ids: string[]; values: number[][] }
    type NodeRes = { predictions?: ResultBlock[]; lineage?: { variant_id?: string | null } }
    let nodeResults: NodeRes[]
    // For a single-variant multi-node pipeline (see multiNodeGraph above) we run
    // dag-ml's folds through the leakage-honest libn4m chain DIRECTLY (folds stay
    // dag-ml's, numerics stay libn4m) — the same orchestration the scheduler's
    // catch-block fallback uses, chosen up front so we never hit the legacy-PLS hang.
    const failedVariants = new Set<string>()
    const runChainOverFolds = () => {
      const prebuilt: Fold[] = [...foldByDagId.entries()].map(([, v], i) => ({ foldId: i + 1, trainIdx: v.trainIdx, valIdx: v.valIdx }))
      const total = Math.max(1, variants.length * folds.length)
      let done = 0
      // Loop EVERY variant over the SAME fold set, bucketing OOF per variant_id so
      // each variant is scored over exactly the validation rows (≈ nSamples), once.
      let firstError: unknown
      for (let vIdx = 0; vIdx < variants.length; vIdx++) {
        const variant = variants[vIdx]
        const vDsl = baseDslByVariant.get(variant.variant_id) ?? dsl
        const buckets = foldRowsByVariant.get(variant.variant_id)!
        try {
          for (let i = 0; i < folds.length; i++) {
            if (signal?.aborted) throw new DOMException('Run cancelled', 'AbortError')
            // announce the STARTING task; pct reflects work already completed.
            const label = multiVariant
              ? `fold ${i + 1}/${folds.length} · variant ${vIdx + 1}/${variants.length}`
              : `fold ${i + 1}/${folds.length}`
            onP?.({ phase: 'fit_cv', pct: Math.min(76, 12 + Math.round((64 * done) / total)), message: label, ...(multiVariant ? { variant: { index: vIdx + 1, total: variants.length } } : {}) })
            const f = prebuilt[i]
            const { pred } = trainAndPredict(ds, vDsl, backend, f.trainIdx, f.valIdx)
            buckets[i].push(...decodeRows(ds, classNames, classIdx, pred, f.valIdx))
            done++
          }
        } catch (error) {
          // A variant that cannot be fitted (e.g. too many PLS components for a
          // fold) is dropped from the search, as in nirs4all; the run fails only
          // when no variant fits.
          if (!multiVariant || !isFitRefusal(error)) throw error
          firstError ??= error
          failedVariants.add(variant.variant_id)
          for (const bucket of buckets) bucket.length = 0
        }
      }
      if (failedVariants.size === variants.length) throw firstError
    }
    if (multiNodeGraph) {
      // Multi-node pipelines aren't schedulable by dag-ml's WASM scheduler in-browser
      // (no per-node controller); run the host-enumerated variants through the
      // leakage-honest libn4m chain over dag-ml's folds. Covers single- AND
      // multi-variant sweeps (and generator-OR candidates folded into steps).
      runChainOverFolds()
      nodeResults = []
    } else {
      try {
        const forcedSchedulerFailure = dagMlRtSmokeForcedFailure('scheduler')
        if (forcedSchedulerFailure) throw forcedSchedulerFailure
        if (multiVariant && nativePlanJson) {
          // Schedule each native-enumerated variant exactly once. An estimator
          // refusal discards that variant's partial results; scheduler failures
          // still fail closed under the strict profile.
          nodeResults = []
          let firstFitError: unknown
          for (const variant of variants) {
            controllerError = undefined
            try {
              const results = JSON.parse(dagml.execute_execution_plan_phase_json(
                nativePlanForVariant(nativePlanJson, variant.variant_id), manifestsJson,
                'run:n4a', cv.seed >>> 0, 'FIT_CV', invoke,
              )) as NodeRes[]
              nodeResults.push(...results)
            } catch (error) {
              if (signal?.aborted || !isFitRefusal(controllerError)) throw error
              firstFitError ??= controllerError
              failedVariants.add(variant.variant_id)
            }
          }
          if (failedVariants.size === variants.length) throw firstFitError
          controllerError = undefined
        } else {
          nodeResults = JSON.parse(
            dagml.execute_campaign_phase_json('plan:n4a', JSON.stringify(graph), JSON.stringify(campaign), manifestsJson, 'run:n4a', cv.seed >>> 0, 'FIT_CV', invoke),
          )
        }
      } catch (err) {
        // A cancel mid-schedule surfaces as the JS controller's AbortError wrapped
        // in a dag-ml runtime_validation error — normalize it back to a clean
        // AbortError so the UI suppresses it (App.tsx) instead of showing a fault.
        if (signal?.aborted) throw new DOMException('Run cancelled', 'AbortError')
        if (controllerError !== undefined) throw controllerError
        // Model-only scheduler failed unexpectedly. Historically this degraded to the
        // libn4m chain SILENTLY — the run still reported "executed by dag-ml". B-018:
        // make the degrade explicit. In strict mode (allowFallback omitted/false) throw a
        // typed RtErrorException; otherwise record an RtError diagnostic + flip
        // schedulerFallback so the result is not misrepresented as a native run, then
        // fall back to the libn4m chain (loops every variant over the folds — no
        // variant is dropped).
        const canFallback = this.policy.schedulerFallback !== 'forbid' && opts.allowFallback === true
        const rtError = rtErrorFromUnknown('run', err, {
          mitigation: canFallback
            ? 'Cross-validation re-ran through the libn4m chain over dag-ml folds — results are valid, but the dag-ml scheduler did not run this phase.'
            : 'Check the model parameters and dataset, then retry. Cross-validation stopped without producing a result.',
          detail: 'dag-ml execute_campaign_phase_json failed.',
        })
        if (!canFallback) throw new RtErrorException(rtError)
        diagnostics.push(rtError)
        schedulerFallback = true
        runChainOverFolds()
        nodeResults = []
      }
    }
    // Bucket every validation block back to its variant + fold (BY variant_id, never
    // by call order) so each variant's OOF is assembled exactly once.
    for (const nr of nodeResults) {
      const vid = nr.lineage?.variant_id ?? variants[0].variant_id
      const bucket = foldRowsByVariant.get(vid) ?? foldRowsByVariant.get(variants[0].variant_id)!
      for (const blk of nr.predictions ?? []) {
        if (blk.partition !== 'validation') continue
        const idx = blk.sample_ids.map(rowOfDagId).filter((v) => Number.isInteger(v) && v >= 0)
        const predMat: Mat = { data: Float64Array.from(blk.values.flat()), rows: blk.sample_ids.length, cols: blk.values[0]?.length ?? 1 }
        const rows = decodeRows(ds, classNames, classIdx, predMat, idx)
        const fi = blk.fold_id ? foldIndexById.get(blk.fold_id) : undefined
        if (fi !== undefined) bucket[fi].push(...rows)
      }
    }
    if (signal?.aborted) throw new DOMException('Run cancelled', 'AbortError')

    // --- score each variant's OOF → one CandidateScore per variant_id ---
    const evaluated: { variant: VariantPlan; vDsl: PipelineDSL; oof: PredRow[]; foldRows: PredRow[][]; cvNode: ReturnType<typeof scoreNode>; metric: number }[] = []
    for (const variant of variants) {
      if (failedVariants.has(variant.variant_id)) continue
      const foldRows = foldRowsByVariant.get(variant.variant_id)!
      const oof = foldRows.flat()
      if (oof.length === 0) throw new Error('dag-ml produced no OOF predictions')
      const cvNode = scoreNode('cv', 'CV Scores', 'cv', oof, task, classNames, p1Context(oof.length))
      const metric = Number(cvNode.metrics[scoreMetric] ?? (task === 'regression' ? Infinity : -Infinity))
      evaluated.push({ variant, vDsl: baseDslByVariant.get(variant.variant_id) ?? dsl, oof, foldRows, cvNode, metric })
    }
    onP?.({ phase: 'fit_cv', pct: 80, message: 'scoring out-of-fold predictions' })

    // --- SELECT: dag-ml ranks the candidates (deterministic argmin/argmax + id
    // tie-break); the host does not pick. Objective: rmse→minimize, accuracy→
    // maximize. Skip the SELECT call for a single variant (nothing to rank). ---
    let winnerIdx = 0
    if (multiVariant) {
      onP?.({ phase: 'select', pct: 82, message: `selecting from ${variants.length} variants` })
      const objective = task === 'regression' ? 'minimize' : 'maximize'
      const policy = { id: 'sel:n4a', metric: { name: scoreMetric, objective } }
      const candidates = evaluated
        .filter((e) => Number.isFinite(e.metric))
        .map((e) => ({ candidate_id: e.variant.variant_id, metrics: { [scoreMetric]: e.metric } }))
      if (candidates.length === 0) throw new Error(`No variant has a validation ${scoreMetric}, so none can be chosen.`)
      const decision = JSON.parse(dagml.select_candidates_json(JSON.stringify(policy), JSON.stringify(candidates), undefined)) as { selected_candidate_id: string }
      const idx = evaluated.findIndex((e) => e.variant.variant_id === decision.selected_candidate_id)
      if (idx >= 0) winnerIdx = idx
    }
    const winner = evaluated[winnerIdx]
    const cvNode = winner.cvNode
    const foldScoreNodes = winner.foldRows.map((rows, i) => scoreNode(`fold-${i + 1}`, `Fold ${i + 1}`, 'fold', rows, task, classNames, p1Context(rows.length)))

    // --- REFIT the SELECTED variant on full-train, score on test (or train), via
    // libn4m. dag-ml's variant scheduler has no per-variant REFIT pin, so the host
    // pins the winner by refitting its effective DSL directly (folds + selection
    // stay dag-ml's; this is host-side pinning, no dag-ml change). ---
    const trainIdx = trainUniverse
    const testIdx = testRowsOf(ds)
    onP?.({ phase: 'refit', pct: 86, message: `final fit on ${trainIdx.length} samples${testIdx.length ? ` · test ${testIdx.length}` : ''}` })
    const scoreIdx = nonAugmentedScoreRows(ds, testIdx.length > 0 ? testIdx : trainIdx)
    const { pred: refitPred, fitted, packageFingerprint } = await refitWithDagMl(ds, winner.vDsl, backend, trainIdx, scoreIdx, signal)
    const refitRows = decodeRows(ds, classNames, classIdx, refitPred, scoreIdx)
    const refitNode = scoreNode('refit', testIdx.length > 0 ? 'Refit · test' : 'Refit · train', 'refit', refitRows, task, classNames, p1Context(refitRows.length))

    onP?.({ phase: 'done', pct: 100 })

    const variantSummaries = multiVariant
      ? evaluated.map((e, i) => ({ variantId: e.variant.variant_id, label: variantLabel(e.variant), metrics: e.cvNode.metrics, selected: i === winnerIdx, pipeline: e.vDsl }))
      : undefined
    return {
      id: `run-${Date.now().toString(36)}`,
      pipelineName: dsl.name,
      taskType: task,
      targetName: ds.targetName,
      refit: refitNode,
      cv: cvNode,
      folds: foldScoreNodes,
      seed: cv.seed,
      engine: 'dag-ml-wasm + libn4m',
      scoreMetric,
      lineage: { engine: 'dag-ml-wasm', compiled: true, executed: !multiNodeGraph && !schedulerFallback, refitExecuted: true, refitProfile: 'browser-composite-host-sidecar-v1', packageFingerprint, schedulerFallback: schedulerFallback || undefined, phase: multiVariant ? 'FIT_CV+SELECT+REFIT+PREDICT' : 'FIT_CV+REFIT+PREDICT', variantCount: variants.length, selectedVariant: winner.variant.variant_id, folds: folds.length, version: dagml.dag_ml_version(), dataProvider },
      model: fitted,
      createdAt: new Date().toISOString(),
      variantCount: variants.length,
      variants: variantSummaries,
      ...(missingTargets ? { missingTargets } : {}),
      ...(diagnostics.length ? { diagnostics } : {}),
    }
  }

  /**
   * Repeated scans of one physical sample. FIT_CV runs natively over physical-sample folds
   * through the relation-attested DAG-ML phase entry: the composite browser controller fits
   * every fold-train scan and returns observation predictions plus the physical-sample
   * targets; DAG-ML aggregates them per its declared policy, scores them and returns the
   * ScoreSet whose sample-level validation average drives the native selection. REFIT and its
   * scoring stay native too (`refitWithDagMl` physical-sample score). No host fold loop,
   * aggregation or metric.
   */
  private async runPhysicalSampleViaDagMl(
    ds: MaterializedDataset, dsl: PipelineDSL, opts: RunOptions, backend: ModelBackend, dagml: DagMlMod,
    identity: PhysicalIdentity, envelopeJson: string | undefined, dataProvider: Record<string, unknown> & { representation?: string }, missingTargets: number,
  ): Promise<RunResult> {
    const { onProgress: onP, signal } = opts
    if (ds.taskType !== 'regression') throw new Error(PHYSICAL_CLASSIFICATION_REFUSAL)
    if (!envelopeJson || !dataProvider.representation) throw new Error('Repeated scans of one physical sample require the dag-ml-data envelope; the provider did not materialize this dataset.')
    const scoring = requireObservationScoringRuntime(dagml)
    const scoreMetric: RunResult['scoreMetric'] = 'rmse'
    const context = (units: number, observations: number): ScoreContext => ({ unit: 'sample', identityBasis: identity.basis, physicalKey: identity.physicalKey, nObservations: observations, nPhysicalSamples: units, aggregation: `dag:sample:${PHYSICAL_SAMPLE_POLICY.method}`, rawObservationMetrics: 'not-computed' })
    const scans = (blocks: RawObservationBlock[]) => blocks.reduce((n, block) => n + block.observation_ids.length, 0)
    // Raw per-scan evidence: execution handle s{i} -> original sample id + declared observation id.
    const rowOfObservation = new Map(identity.observationHandle.map((handle, i) => [handle, i]))
    const rawEvidence = (cvBlocks: RawObservationBlock[], heldout: RawObservationBlock): RawObservationEvidence => {
      const mapping: RawObservationEvidence['identity'] = {}
      for (const block of [...cvBlocks, heldout]) {
        for (const handle of block.observation_ids) {
          const row = rowOfObservation.get(handle)
          if (row === undefined) throw new Error(`Raw prediction block names an unknown observation ${handle}`)
          mapping[handle] = { sampleId: identity.physicalLabel[row] ?? ds.sampleIds[row], observationId: ds.observationIds?.[row] ?? null }
        }
      }
      return { cv: cvBlocks, heldout, identity: mapping }
    }
    const metricsOf = (report: RegressionReport) => ({ rmse: report.metrics.rmse, mae: report.metrics.mae, r2: report.metrics.r2, n: report.row_count })
    // Display rows of DAG-ML's physical-sample predictions, under the original sample ids.
    const physicalRows = (blocks: SampleBlock[]): PredRow[] => blocks.flatMap((block) => block.sample_ids.map((handle, j) => {
      const row = identity.rowsOf.get(handle)?.[0]
      if (row === undefined) throw new Error(`DAG-ML returned unknown physical sample ${handle}`)
      const actual = ds.y[row]
      const predicted = block.values[j][0]
      return { sampleId: identity.physicalLabel[row] ?? ds.sampleIds[row], actual, predicted, residual: predicted - actual }
    }))
    const nodeOf = (id: string, name: string, kind: ScoreNode['kind'], report: RegressionReport, rows: PredRow[], observations: number): ScoreNode =>
      ({ id, name, kind, metrics: metricsOf(report), predictions: rows, status: 'completed', scoreContext: context(report.row_count, observations) })
    const trainIdx = trainRowsOf(ds)
    const testIdx = testRowsOf(ds)
    const scoreIdx = nonAugmentedScoreRows(ds, testIdx.length > 0 ? testIdx : trainIdx)
    const refitNodeOf = (score: PhysicalSampleScore | undefined): ScoreNode => {
      if (!score) throw new Error('DAG-ML returned no physical-sample REFIT score')
      return nodeOf('refit', testIdx.length > 0 ? 'Refit · test' : 'Refit · train', 'refit', score.report, physicalRows([score.aggregated]), score.observations.observation_ids.length)
    }
    const identityLineage = {
      identityProfile: 'physical-sample', identityBasis: identity.basis, physicalKey: identity.physicalKey, physicalSamples: identity.handles.length, observations: ds.nSamples,
      aggregationPolicy: PHYSICAL_SAMPLE_POLICY, ...(identity.predictReuse.length ? { predictReuse: identity.predictReuse } : {}),
      // Raw observation predictions are retained by Web on RunResult.rawObservationPredictions
      // (selected pipeline only); raw observation-level metrics are not computed (no DAG-ML
      // runtime scorer for them; Web computes none).
      rawObservationPredictions: 'retained on RunResult.rawObservationPredictions: selected FIT_CV fold blocks + REFIT scoring replay, with original-id mapping',
      rawObservationMetrics: 'not computed: DAG-ML has no runtime observation-level parallel scorer (emit_parallel_metrics is declarative); not requested',
    }

    if (!dsl.cv) {
      onP?.({ phase: 'refit', pct: 10, message: `fitting on ${trainIdx.length} scans of ${handlesOf(identity, trainIdx).length} physical samples — no CV` })
      const lineage = await compileWithDagMl(dsl)
      const { fitted, packageFingerprint, refitScores, physicalScore } = await refitWithDagMl(ds, dsl, backend, trainIdx, scoreIdx, signal)
      const refit = refitNodeOf(physicalScore)
      onP?.({ phase: 'done', pct: 100 })
      return {
        id: `run-${Date.now().toString(36)}`, pipelineName: dsl.name, taskType: ds.taskType, targetName: ds.targetName,
        refit, folds: [], seed: 0, engine: 'dag-ml-wasm + libn4m', scoreMetric,
        lineage: { engine: 'dag-ml-wasm', compiled: lineage.compiled, executed: true, phase: 'REFIT+PREDICT', controllerProfile: 'browser-composite-host-sidecar-v1', packageFingerprint, version: lineage.version, dataProvider, refitScores, ...identityLineage },
        model: fitted, createdAt: new Date().toISOString(), ...(missingTargets ? { missingTargets } : {}),
        rawObservationPredictions: rawEvidence([], physicalScore!.observations),
      }
    }

    const cv = dsl.cv
    if (handlesOf(identity, trainIdx).length < 2) throw new Error('Cross-validation needs at least 2 training physical samples.')
    const foldSet = buildNativeFolds(dagml, ds, cv, trainIdx)
    const foldById = new Map(foldSet.folds.map((fold) => [fold.fold_id, fold]))
    // Variant enumeration as on the observation-per-sample lane (native plan for a
    // model-only graph; the existing sweep grid for a multi-node pipeline).
    const baseVariant: VariantPlan = { variant_id: 'variant:base', choices: {}, fingerprint: 'base' }
    const multiNodeGraph = dsl.steps.length > 0 || (dsl.containers?.some((c) => c.container !== 'generator' && c.branches.length >= 2) ?? false) || !!dsl.branch
    let variants: VariantPlan[]
    if (multiNodeGraph) variants = expandSweepVariants(dsl)
    else {
      const compat = JSON.parse(dagml.compile_pipeline_dsl_artifact_json(JSON.stringify(toCompatDsl(dsl))))
      compat.campaign_template.split_invocation.fold_set = foldSet
      compat.campaign_template.root_seed = cv.seed
      try {
        const plan = JSON.parse(dagml.build_execution_plan_json('plan:n4a', JSON.stringify(compat.graph), JSON.stringify(compat.campaign_template), JSON.stringify(modelManifest(dagml)))) as { variants: VariantPlan[] }
        variants = plan.variants.length ? plan.variants : [baseVariant]
      } catch (error) {
        if (/max_variants|exceed/i.test(error instanceof Error ? error.message : String(error))) throw new Error('Too many variants for the configured cap — lower a sweep range or raise the variant cap.')
        throw error
      }
    }

    // The FIT_CV envelope attests exactly the CV cohort's relations (Train physical samples,
    // including declared target-missing ones); held-out samples never enter it.
    const cohort = new Set([...foldSet.sample_ids, ...(foldSet.target_missing_sample_ids ?? [])])
    const envelope = JSON.parse(envelopeJson)
    envelope.coordinator_relations.records = (envelope.coordinator_relations.records as { sample_id: string }[]).filter((record) => cohort.has(record.sample_id))
    envelope.relation_fingerprint = dagml.sample_relation_set_fingerprint_json(JSON.stringify(envelope.coordinator_relations))
    const envelopeText = JSON.stringify(envelope)

    type Evaluated = { variant: VariantPlan; vDsl: PipelineDSL; cv: RegressionReport; folds: RegressionReport[]; blocks: SampleBlock[]; raw: RawObservationBlock[]; scores: unknown }
    const evaluated: Evaluated[] = []
    let firstFitError: unknown
    onP?.({ phase: 'fit_cv', pct: 10, message: `building ${foldSet.folds.length}-fold CV over ${foldSet.sample_ids.length} physical samples` })
    for (const [vIdx, variant] of variants.entries()) {
      if (signal?.aborted) throw new DOMException('Run cancelled', 'AbortError')
      const vDsl = effectiveDsl(dsl, variant)
      const { manifests, artifact, node, dataPort, concreteDsl } = compositeModelPlan(dagml, ds, vDsl, 'graph:web-physical-cv')
      const campaign = artifact.campaign_template
      campaign.root_seed = cv.seed
      campaign.split_invocation = { id: 'split:web-physical-cv', controller_id: null, leakage_policy: campaign.leakage_policy, params: { kind: 'precomputed' }, fold_set: foldSet }
      campaign.data_bindings = { [node.id]: [{
        node_id: node.id, input_name: dataPort.name, request_id: 'nir-to-tabular',
        schema_fingerprint: envelope.schema_fingerprint, plan_fingerprint: envelope.plan_fingerprint,
        relation_fingerprint: envelope.relation_fingerprint, output_representation: dataProvider.representation,
        feature_set_id: 'X', source_ids: ['nir'], require_relations: true,
      }] }
      campaign.shape_plans = { [node.id]: physicalShapePlan(node.id, 'fold_train', 'fold_validation') }
      const planJson = dagml.build_execution_plan_json(`plan:web-physical-cv:${vIdx}`, JSON.stringify(artifact.graph), JSON.stringify(campaign), manifests)
      const planVariants = (JSON.parse(planJson) as { variants: { variant_id: string }[] }).variants
      if (planVariants.length !== 1) throw new Error('The composite physical-sample FIT_CV plan must be one concrete variant')
      onP?.({ phase: 'fit_cv', pct: Math.min(76, 12 + Math.round((64 * vIdx) / variants.length)), message: variants.length > 1 ? `variant ${vIdx + 1}/${variants.length}` : 'cross-validation', ...(variants.length > 1 ? { variant: { index: vIdx + 1, total: variants.length } } : {}) })
      let controllerError: unknown
      const invoke = (owner: string, taskJson: string): string => {
        if (signal?.aborted) throw new DOMException('Run cancelled', 'AbortError')
        const task = JSON.parse(taskJson) as Record<string, unknown> & { phase: string; fold_id?: string | null; node_plan: { node_id: string; params: { web_pipeline?: unknown } } }
        if (owner !== OWNER || task.phase !== 'FIT_CV') throw new Error('Unexpected native browser FIT_CV task')
        if (!sameJson(task.node_plan.params.web_pipeline, concreteDsl)) throw new Error('Native FIT_CV pipeline differs from the declared browser pipeline')
        const fold = task.fold_id ? foldById.get(task.fold_id) : undefined
        if (!fold) throw new Error(`Native FIT_CV task names an unknown fold ${task.fold_id}`)
        const trainRows = expandFoldRows(identity, fold.train_sample_ids, 'train', ds)
        const valRows = expandFoldRows(identity, fold.validation_sample_ids, 'validation', ds)
        let pred: Mat
        try {
          pred = trainAndPredict(ds, concreteDsl, backend, trainRows, valRows).pred
        } catch (error) {
          controllerError = error
          throw error
        }
        const valHandles = handlesOf(identity, valRows)
        return JSON.stringify({
          ...create_dag_ml_node_result(task, null),
          predictions: [],
          observation_predictions: [{
            prediction_id: `pred:${task.node_plan.node_id}:${variant.variant_id}:${task.fold_id}:obs`, producer_node: task.node_plan.node_id, producer_port: 'oof',
            partition: 'validation', fold_id: task.fold_id, observation_ids: valRows.map((i) => identity.observationHandle[i]),
            values: matToRows(pred), target_names: [ds.targetName],
          }],
          // Complete physical-sample truth for the validated samples, from the provider-served y.
          regression_targets: [{
            level: 'sample', unit_ids: valHandles.map((id) => ({ level: 'sample', id })),
            values: valHandles.map((id) => [ds.y[identity.rowsOf.get(id)![0]]]), target_names: [ds.targetName],
          }],
        })
      }
      let out: { node_results: { predictions?: SampleBlock[]; observation_predictions?: RawObservationBlock[] }[]; scores: { reports?: RegressionReport[] } | null }
      try {
        out = JSON.parse(scoring.execute_execution_plan_phase_with_envelope_json(planJson, manifests, envelopeText, planVariants[0].variant_id, 'run:web-physical-cv', String(cv.seed), 'FIT_CV', invoke))
      } catch (error) {
        if (signal?.aborted) throw new DOMException('Run cancelled', 'AbortError')
        // A variant that cannot be fitted is dropped from the search, as on the other lane.
        if (variants.length > 1 && isFitRefusal(controllerError)) {
          firstFitError ??= controllerError
          continue
        }
        throw controllerError ?? error
      }
      const reports = out.scores?.reports ?? []
      const sampleValidation = (foldId: string) => reports.find((r) => r.partition === 'validation' && r.level === 'sample' && r.producer_node === node.id && r.fold_id === foldId)
      const cvReport = sampleValidation('avg')
      if (!cvReport) throw new Error('DAG-ML returned no sample-level cross-fold validation score for the physical-sample run')
      const folds = foldSet.folds.map((fold) => {
        const report = sampleValidation(fold.fold_id)
        if (!report) throw new Error(`DAG-ML returned no sample-level validation score for ${fold.fold_id}`)
        return report
      })
      const blocks = out.node_results.flatMap((result) => result.predictions ?? []).filter((block) => block.partition === 'validation')
      // The raw per-scan validation blocks DAG-ML returned with its node results (kept as is).
      const raw = out.node_results.flatMap((result) => result.observation_predictions ?? []).filter((block) => block.partition === 'validation')
      if (foldSet.folds.some((fold) => raw.filter((block) => block.fold_id === fold.fold_id).length !== 1)) throw new Error('DAG-ML did not return exactly one raw observation block per fold')
      evaluated.push({ variant, vDsl, cv: cvReport, folds, blocks, raw, scores: out.scores })
    }
    if (!evaluated.length) throw firstFitError
    onP?.({ phase: 'fit_cv', pct: 80, message: 'physical-sample validation scored by dag-ml' })

    // SELECT on the DAG-ML sample-level validation average (never on observation rows).
    let winnerIdx = 0
    if (variants.length > 1) {
      onP?.({ phase: 'select', pct: 82, message: `selecting from ${variants.length} variants` })
      const candidates = evaluated
        .filter((e) => Number.isFinite(e.cv.metrics[scoreMetric]))
        .map((e) => ({ candidate_id: e.variant.variant_id, metrics: { [scoreMetric]: e.cv.metrics[scoreMetric] } }))
      if (candidates.length === 0) throw new Error(`No variant has a validation ${scoreMetric}, so none can be chosen.`)
      const decision = JSON.parse(dagml.select_candidates_json(JSON.stringify({ id: 'sel:n4a-physical', metric: { name: scoreMetric, objective: 'minimize' } }), JSON.stringify(candidates), undefined)) as { selected_candidate_id: string }
      const idx = evaluated.findIndex((e) => e.variant.variant_id === decision.selected_candidate_id)
      if (idx >= 0) winnerIdx = idx
    }
    const winner = evaluated[winnerIdx]
    const cvNode = nodeOf('cv', 'CV Scores', 'cv', winner.cv, physicalRows(winner.blocks), scans(winner.raw))
    const foldScoreNodes = foldSet.folds.map((fold, i) => nodeOf(`fold-${i + 1}`, `Fold ${i + 1}`, 'fold', winner.folds[i], physicalRows(winner.blocks.filter((block) => block.fold_id === fold.fold_id)), scans(winner.raw.filter((block) => block.fold_id === fold.fold_id))))

    onP?.({ phase: 'refit', pct: 86, message: `final fit on ${trainIdx.length} scans${testIdx.length ? ` · test ${testIdx.length}` : ''}` })
    const { fitted, packageFingerprint, refitScores, physicalScore } = await refitWithDagMl(ds, winner.vDsl, backend, trainIdx, scoreIdx, signal)
    const refitNode = refitNodeOf(physicalScore)
    onP?.({ phase: 'done', pct: 100 })
    const multiVariant = variants.length > 1
    return {
      id: `run-${Date.now().toString(36)}`, pipelineName: dsl.name, taskType: ds.taskType, targetName: ds.targetName,
      refit: refitNode, cv: cvNode, folds: foldScoreNodes, seed: cv.seed, engine: 'dag-ml-wasm + libn4m', scoreMetric,
      lineage: {
        engine: 'dag-ml-wasm', compiled: true, executed: true, refitExecuted: true, refitProfile: 'browser-composite-host-sidecar-v1', packageFingerprint,
        phase: multiVariant ? 'FIT_CV+SELECT+REFIT+PREDICT' : 'FIT_CV+REFIT+PREDICT', variantCount: variants.length, selectedVariant: winner.variant.variant_id,
        folds: foldSet.folds.length, version: dagml.dag_ml_version(), dataProvider, scoreSet: winner.scores, refitScores, ...identityLineage,
      },
      model: fitted, createdAt: new Date().toISOString(), variantCount: variants.length,
      variants: multiVariant ? evaluated.map((e, i) => ({ variantId: e.variant.variant_id, label: variantLabel(e.variant), metrics: metricsOf(e.cv), selected: i === winnerIdx, pipeline: e.vDsl })) : undefined,
      ...(missingTargets ? { missingTargets } : {}),
      // Only the selected variant's raw blocks are returned; losing variants' blocks are dropped.
      rawObservationPredictions: rawEvidence(winner.raw, physicalScore!.observations),
    }
  }

  async predict(model: FittedPipeline, Xnew: Float64Array, nSamples: number, nFeatures: number, featureNames?: string[]): Promise<PredictResult> {
    return predictionResult(model, await this.predictMatrix(model, Xnew, nSamples, nFeatures, featureNames))
  }

  /** The replayed prediction matrix (rows x outputs) behind `predict`, before any class relabelling. */
  async predictMatrix(model: FittedPipeline, Xnew: Float64Array, nSamples: number, nFeatures: number, featureNames?: string[]): Promise<Mat> {
    const backend = (model.state as FittedState).backendId === 'mljs-classic'
      ? await loadMlJsBackend() : await loadLibn4mBackend()
    return replayWithDagMl(model, Xnew, nSamples, nFeatures, backend, featureNames)
  }

  async exportModel(model: FittedPipeline, { allowTrainingRows }: ExportOptions): Promise<FittedPipeline> {
    const backend = (model.state as FittedState).backendId === 'mljs-classic'
      ? await loadMlJsBackend() : await loadLibn4mBackend()
    const prior = (model.state as FittedState & { nativeRefit?: NativeRefitState }).nativeRefit
    if (prior) {
      try { await validateCarrierBinding(model, backend) }
      catch { throw new Error('Cannot export a modified browser REFIT sidecar') }
    }
    const exported = exportPipeline(model, allowTrainingRows, backend)
    const state = exported.state as FittedState & { nativeRefit?: NativeRefitState }
    if (state.nativeRefit) await validateCarrierBinding(exported, backend)
    return exported
  }
}

export const dagMlExecAvailable = dagMlAvailable
