import { nodeByType } from '@/catalog/nodes'
import { chart, load_dag_ml_wasm, load_methods_wasm, operator, run, type Fold, type RowTable } from 'nirs4all'
import { keepRows } from '@/data/targets'
import { recipeInput, usesCoreRun } from './core-recipe'
import { buildNativeFolds, expandFoldRows, foldLabel } from './grouped-cv'
import { physicalIdentity } from './relations'
import { trainRowsOf } from './partition'
import type { OwnerPreviewOptions } from './preview-options'
import type { PlaygroundResult, PlaygroundRunRequest, StepOutcome } from 'nirs4all-ui/playground'
import type { Matrix, ParamValue } from './wasm/methods/index.js'
import type { MaterializedDataset } from './types'

export interface OwnerPreviewMessage {
  type: 'preview'
  id: string
  datasetKey: string
  ds: MaterializedDataset
  request: PlaygroundRunRequest
  options?: OwnerPreviewOptions
}

/** Exploration only. No estimator is fitted or scored. */
export async function runOwnerPreview(msg: OwnerPreviewMessage, signal: AbortSignal): Promise<PlaygroundResult> {
  const { ds, request } = msg
  if (msg.id !== request.id || msg.datasetKey !== request.datasetId) throw new Error('Preview dataset/request mismatch.')
  const methods = await load_methods_wasm()
  signal.throwIfAborted()
  // Missing spectral values (NaN under the owner mask) never reach Methods: the preview runs on the
  // rows with complete spectra and says which rows it left out. The dataset itself is unchanged.
  // An infinite value is not a missing value: it reaches the owner, which refuses it.
  const rows: number[] = []
  for (let row = 0; row < ds.nSamples; row++) {
    let complete = true
    for (let j = 0; j < ds.nFeatures && complete; j++) complete = !Number.isNaN(ds.X[row * ds.nFeatures + j])
    if (complete) rows.push(row)
  }
  const omitted = ds.nSamples - rows.length
  if (omitted && !rows.length) throw new Error(`Every sample has a missing spectral value: this preview needs at least one complete spectrum. The dataset is unchanged; a run can replace the missing values instead (run settings).`)
  const outputRow = new Map(rows.map((row, index) => [row, index]))
  const takeRows = (picked: readonly number[]): Matrix => {
    const data = new Float64Array(picked.length * ds.nFeatures)
    picked.forEach((row, i) => data.set(ds.X.subarray(row * ds.nFeatures, (row + 1) * ds.nFeatures), i * ds.nFeatures))
    return { data, rows: picked.length, cols: ds.nFeatures }
  }
  const raw: Matrix = omitted ? takeRows(rows) : { data: ds.X, rows: ds.nSamples, cols: ds.nFeatures }
  let X: Matrix = raw
  const steps: StepOutcome[] = []
  const trainFit = msg.options?.fitScope === 'train'
  const fitMessage = trainFit
    ? 'Preprocessing is fitted on labelled train rows (all labelled non-predict rows when no train partition exists), then applied to all displayed rows.'
    : 'Preprocessing is fitted on all displayed rows.'
  const warnings = [`${fitMessage} Centred PCA uses all displayed rows; exploration only, no model is trained or scored.`]
  if (omitted) warnings.push(`${omitted} sample${omitted === 1 ? '' : 's'} left out: missing values. This preview (preprocessing, PCA and folds) is computed on the ${rows.length} of ${ds.nSamples} samples with complete spectra; the dataset is unchanged.`)
  // fit rows as output rows of the preview (the training cohort restricted to complete spectra)
  const fitRows = trainFit ? trainRowsOf(ds).flatMap((row) => outputRow.get(row) ?? []) : null
  const enabled = request.steps.filter(step => step.enabled)
  const recipe: { methodId: string; params: Record<string, ParamValue> }[] = []
  let needsAxis = false
  for (const step of enabled) {
    signal.throwIfAborted()
    const node = nodeByType(step.operatorId)
    if (!step.operatorId.startsWith('n4m:') || node?.category !== 'preprocessing'
      || node.native?.role !== 'transformer' || node.native.inputs.y === 'required'
      || node.native.inputs.labels === 'required' || node.params.some((param) => param.type === 'array')) {
      throw new Error(`Preview operator ${step.operatorId} is unavailable in Web: only unsupervised native preprocessing transformers are supported.`)
    }
    const params: Record<string, ParamValue> = {}
    for (const [name, value] of Object.entries(step.params)) {
      if (!node.params.some((param) => param.name === name)) throw new Error(`Unknown preview parameter ${name}.`)
      if (value === undefined) continue
      if (typeof value !== 'number' && typeof value !== 'string' && typeof value !== 'boolean') {
        throw new Error(`Unsupported preview parameter ${name}.`)
      }
      params[name] = value
    }
    needsAxis ||= node.native.inputs.axis !== 'none'
    recipe.push({ methodId: node.native.methodId, params })
  }
  if (recipe.length) {
    if (fitRows && !fitRows.length) throw new Error(`Preprocessing preview needs rows of the training cohort with a value for “${ds.targetName}” and complete spectra; there are none. Choose another target to show, or view the raw spectra.`)
    if ((!fitRows || fitRows.length === raw.rows) && !needsAxis) {
      // A transformer-only native recipe with no targets returns one block in input order.
      const transforms = recipe.map(({ methodId, params }) => ({ method_id: methodId, role: 'transformer', params }))
      const ids = rows.map(row => 's' + row)
      const result = await run({ steps: transforms, candidates: [{}] }, { X: raw, sample_ids: ids }, { save_artifacts: false })
      const block = result.blocks?.[0] as RowTable | undefined
      if (!block || block.values.length !== rows.length || block.values.some((row, i) => row.length !== raw.cols || block.sample_ids[i] !== ids[i])) {
        throw new Error('Preprocessing changed the row or axis layout of the preview.')
      }
      X = { ...raw, data: Float64Array.from(block.values.flat()) }
    } else {
      // Core returns only fitted rows and has no separate axis argument for unitless coordinates.
      const pipeline = methods.RolePipeline.fromSteps(recipe)
      try {
        pipeline.fit(fitRows ? takeRows(fitRows.map(i => rows[i])) : raw, undefined, needsAxis ? { axis: ds.axis } : {})
        signal.throwIfAborted()
        X = pipeline.transform(raw)
        if (X.rows !== raw.rows || X.cols !== raw.cols) throw new Error('Preprocessing changed the row or axis layout of the preview.')
      } finally {
        pipeline.dispose()
      }
    }
    for (const step of enabled) steps.push({ stepId: step.id, status: 'ok', shape: [X.rows, X.cols], message: `Native Methods transform. ${fitMessage} Exploration only.` })
  }
  // output rows of the preview, each mapped to its dataset row by `rows`
  const outputs = Array.from({ length: X.rows }, (_, index) => index)
  const result: PlaygroundResult = {
    requestId: request.id,
    rows,
    spectra: outputs.map((index) => X.data.subarray(index * X.cols, (index + 1) * X.cols)),
    wavelengths: ds.axis,
    unit: ds.axisUnit,
    steps,
    projection: null,
    loadings: null,
    outliers: null,
    folds: null,
    repetitions: null,
    warnings,
  }
  if (request.needs.projection === 'umap') warnings.push('UMAP is unavailable in Web; no substitute projection is returned.')
  if (request.needs.outliers) warnings.push('Outlier monitoring is unavailable in Web: a reference/monitored protocol has not been configured.')
  if (request.needs.folds && msg.options?.folds) {
    try {
      const cv = msg.options.folds
      const input = omitted ? keepRows(ds, ds.sampleIds.map((_, i) => outputRow.has(i))) : ds
      const dsl = msg.options.pipeline
      const special = dsl?.model && !usesCoreRun(input, { ...dsl, cv })
      let folds
      if (special) {
        const identity = physicalIdentity(input)
        const native = buildNativeFolds(await load_dag_ml_wasm(), input, cv, trainRowsOf(input))
        folds = native.folds.map((fold, index) => ({
          label: foldLabel(input, index),
          train: expandFoldRows(identity, fold.train_sample_ids, 'train', input),
          test: expandFoldRows(identity, fold.validation_sample_ids, 'validation', input),
        }))
      } else {
        const { data, split, identity, positions: original } = await recipeInput(input, { name: 'Preview', steps: [], ...dsl, cv })
        // The chart validates a complete recipe, but never fits the estimator.
        const model = operator(input.taskType === 'regression' ? 'n4m:models.regularized.ridge' : 'n4m:models.classification.pls_lda')
        const first = dsl?.split ? [{ split: dsl.split.type, params: dsl.split.params }] : []
        const view = await chart('folds', { dataset: data, pipeline: [...first, ...split, { model }], random_state: cv.seed })
        const positions = new Map(identity.observationHandle.map((id, row) => [id, original[row]]))
        folds = view.folds.map((fold: Fold, index: number) => ({
          label: foldLabel(input, index),
          train: fold.train_sample_ids.map(id => positions.get(id)!),
          test: fold.validation_sample_ids.map(id => positions.get(id)!),
        }))
      }
      signal.throwIfAborted()
      result.folds = { splitter: 'DAG-ML native CV (physical samples and declared groups)', kind: 'cv', folds }
      warnings.push(ds.folds?.length ? 'Preview uses the dataset-declared folds.' :
        `Preview folds are generated by DAG-ML on the run's labelled training cohort, physical samples and declared groups. ${cv.folds} folds, seed ${cv.seed}, strategy ${cv.strategy ?? 'auto'}. Rows outside that cohort are not in CV. They match a run only with the same CV configuration.`)
    } catch (error) {
      signal.throwIfAborted()
      warnings.push(`DAG-ML preview folds refused: ${error instanceof Error ? error.message : String(error)}`)
    }
  } else if (request.needs.folds) warnings.push('Preview folds require an explicit host CV configuration; configure CV in the pipeline editor.')
  if (request.needs.repetitions) warnings.push('Repetition distances are unavailable in Web.')
  if (request.needs.projection === 'pca' || request.needs.loadings) {
    // DatasetView has always projected raw X; partition filters affect drawing only.
    const projectionX = msg.options?.profile === 'dataset-view' ? raw : X
    const components = Math.min(request.needs.components, projectionX.rows - 1, projectionX.cols)
    if (components < 1) warnings.push('PCA is unavailable in Web for fewer than two displayed rows or no features.')
    else {
      const pca = methods.preflightPca(projectionX, components)
      warnings.push(`PCA computed by Methods, centred on all displayed ${msg.options?.profile === 'dataset-view' ? 'raw' : 'preview'} rows; exploration only.`)
      // Display fractions use the owner's eigenvalues and full covariance trace.
      const explained = Array.from(pca.eigenvalues, (value, index) => pca.unresolved[index] !== 0 || !(pca.fullMoments[0] > 0) ? NaN : value / pca.fullMoments[0])
      if (request.needs.projection === 'pca') result.projection = {
        method: 'pca',
        explained,
        coordinates: outputs.map((index) => pca.scores.data.subarray(index * pca.scores.cols, (index + 1) * pca.scores.cols)),
      }
      if (request.needs.loadings) result.loadings = {
        explained,
        components: Array.from({ length: pca.loadings.rows }, (_, row) =>
          pca.loadings.data.subarray(row * pca.loadings.cols, (row + 1) * pca.loadings.cols)),
      }
      const unresolved = Array.from(pca.unresolved).flatMap((value, index) => value !== 0 ? [`PC${index + 1}`] : [])
      if (unresolved.length) warnings.push(`Methods reports unresolved PCA components: ${unresolved.join(', ')}. Their explained variance is unavailable, never zero percent.`)
    }
  }
  signal.throwIfAborted()
  return result
}
