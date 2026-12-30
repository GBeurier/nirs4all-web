// Formats decodes instrument files. IO reads delimited tables and owns inference,
// joins and assembly. Keep the original bytes, plan and record for the workspace.
import { bands, dataset as openDataset, dataset_summary, metadata as readMetadata, rows, x, y, type Dataset } from 'nirs4all'
import { groupColumnOf, isRelationColumn, metadataRelations } from '@/engine/relations'
import { IO_RECORD, type DatasetTarget, type MaterializedDataset, type Partition } from '@/engine/types'
import { load_data_io_wasm } from 'nirs4all'
import { columnName } from '@/engine/feature-identity'
import { numericCoordinates } from '@/engine/wasm/io/numeric-wire'
import type { TableDescription, AssembledAxis, AssembledBlock, AssembledDataset, AssembledIdentityProvenance, AssembledMatrix, AssembledTargetColumn, InferOptions, NamedFile } from '@/engine/wasm/io/types/nirs4all-io'
import { declarations, rememberInput, type Declarations } from './file-input'
import { incompleteOf, selectDatasetTarget } from './targets'

export interface DecodedFile {
  ok: boolean
  file: string
  records?: SpectralRecord[]
  error?: string
}
export interface SpectralRecord {
  signals?: Record<string, { axis?: { values?: number[]; unit?: string }; values?: number[] }>
  targets?: Record<string, number | string>
  metadata?: { row_index?: number; sample_id?: string; id?: string; partition?: string }
  provenance?: { format?: string; reader?: string }
}
export interface Analysis {
  decoded: DecodedFile[]
  plan: DatasetPlan | null
  readers: { count: number; features: Record<string, boolean> }
}
export interface DatasetPlan {
  overall_score?: number
  structure?: Decision
  signal_type?: Decision
  task_type?: Decision
  axis?: { n?: number; unit?: string; range?: [number, number] }
  warnings?: string[]
  recommendations?: string[]
  resolved_spec?: DatasetSpec | null
  blocked?: boolean
  /** Per-input owner diagnostics, never loading settings. */
  params?: Record<string, { header_ambiguous?: boolean }>
}
interface Decision {
  value?: string
  score?: number
  evidence?: string[]
}
export interface DatasetSpec {
  schema_version?: number
  name?: string
  task_type?: string
  signal_type?: string
  sources?: { id: string; role: string; input: string | string[]; partition?: string; columns?: { role: string; select: unknown }[]; params?: Record<string, unknown>; key?: unknown }[]
  [k: string]: unknown
}

/** Name the feature source declared by io, regardless of uploaded file order. */
export function datasetSpecInputName(plan: DatasetPlan | null | undefined): string | undefined {
  const input = plan?.resolved_spec?.sources?.find((source) => source.role === 'features' || source.role === 'mixed')?.input
  return Array.isArray(input) ? input[0] : input
}

/** Delimited text is read by nirs4all-io itself (as bytes); only other files go through Formats. */
const TABULAR_TEXT = /\.(csv|tsv|txt)$/i

function recordSets(decoded: DecodedFile[]) {
  return decoded.flatMap(({ ok, file, records }) => ok && records?.length
    ? [{ source: file, format: records[0].provenance?.format ?? '', records }] : [])
}

export async function analyzeFiles(files: NamedFile[], options: InferOptions = {}): Promise<Analysis> {
  const { formats, io } = await load_data_io_wasm()
  const decoded: DecodedFile[] = []
  for (const f of files) {
    if (TABULAR_TEXT.test(f.name)) continue
    try {
      const records = formats.openBytes(f.name, f.bytes) as SpectralRecord[]
      if (Array.isArray(records) && records.length) {
        decoded.push({ ok: true, file: f.name, records })
      } else {
        decoded.push({ ok: false, file: f.name, error: 'no records decoded' })
      }
    } catch (e) {
      decoded.push({ ok: false, file: f.name, error: e instanceof Error ? e.message : String(e) })
    }
  }
  let plan: DatasetPlan | null = null
  try {
    plan = io.inferDataset(files, recordSets(decoded), options) as DatasetPlan
  } catch (e) {
    plan = { warnings: [`io inference failed: ${e instanceof Error ? e.message : String(e)}`], resolved_spec: null }
  }
  let readers = { count: 0, features: {} as Record<string, boolean> }
  try {
    const cat = formats.readerCatalog() as unknown[]
    readers = { count: Array.isArray(cat) ? cat.length : 0, features: (formats.features() as Record<string, boolean>) ?? {} }
  } catch {
    /* optional */
  }
  return { decoded, plan, readers }
}

export async function validateSpec(spec: DatasetSpec): Promise<{ ok: boolean; error?: string }> {
  try {
    const { io } = await load_data_io_wasm()
    io.validate(JSON.stringify(spec))
    return { ok: true }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

// The workspace also accepts older records without partition_order or axis packets.
// Use the owner's field types for the subset this screen reads.
type IoMatrix = Pick<AssembledMatrix, 'data' | 'n_rows' | 'n_cols' | 'validity'>
type IoTargetColumn = Pick<AssembledTargetColumn, 'kind' | 'name'> & {
  block: Pick<IoMatrix, 'n_rows' | 'n_cols' | 'validity'>
}
type IoBlock = Pick<AssembledBlock, 'n_samples' | 'feature_headers' | 'header_units' | 'signal_types' | 'y_headers' | 'metadata' | 'weights' | 'weights_header'> & {
  source_ids?: readonly string[]
  representation_ids?: readonly string[]
  x: readonly IoMatrix[]
  feature_axes?: readonly (readonly AssembledAxis[])[]
  y: { columns: readonly IoTargetColumn[]; data: Float64Array } | null
  y_categorical?: Record<string, { categories?: readonly string[] }>
}
export type AssembledFull = Pick<AssembledDataset, 'name' | 'task_type' | 'signal_type' | 'n_sources' | 'folds'> & {
  partition_order?: readonly string[]
  blocks: Record<string, IoBlock>
  identity?: { provenance?: Partial<AssembledIdentityProvenance> }
}

/** The complete original io evidence of a dataset, kept by reference at the host boundary:
 *  the owner record (all sources and targets, masks, identity, axes), the spec it was
 *  assembled with, the io analysis and the input bytes. */
export interface IoRetained {
  inputs: NamedFile[]
  analysis: Analysis
  spec: DatasetSpec
  record: AssembledFull | string
  options?: Declarations
}

/** The retained io evidence of a dataset ingested through io (undefined for any other dataset). */
export const ioRetainedOf = (dataset: MaterializedDataset): IoRetained | undefined => dataset[IO_RECORD] as IoRetained | undefined
/** Attach the same evidence on load and on workspace restore. */
export function rehydrateIoRetained(dataset: MaterializedDataset, retained?: IoRetained): MaterializedDataset {
  if (retained) dataset[IO_RECORD] = retained
  return dataset
}
/** How the owner record is projected for the views. */
export interface IoProjectionChoice {
  /** target column projected onto `y` (default: the first owner target). Every target stays in
   *  `MaterializedDataset.targets`; the target to model is chosen when a run is launched. */
  target?: string
}

/**
 * Closed mapping of io partition names onto the engine's roles. `val`/`validation` is a
 * held-out evaluation set (kept with its io name, never used for selection). Anything else
 * is refused: Web does not guess whether an unknown partition may be trained on.
 */
export function classifyIoPartition(name: string): Partition {
  switch (name.trim().toLowerCase()) {
    case 'train': case 'cal': case 'calibration':
      return 'train'
    case 'test': case 'holdout': case 'val': case 'validation':
      return 'test'
    case 'predict': case 'pred': case 'infer': case 'unknown':
      return 'predict'
    default:
      throw new Error(`nirs4all-io partition "${name}" has no known role (train/cal, test/holdout, val/validation, predict). Rename it in the dataset spec; Web does not guess a role for it.`)
  }
}

function metadataColumn(name: string, cells: (number | bigint | string | boolean | null)[]) {
  // Keep the full digits of big integers and relation IDs.
  const numeric = !isRelationColumn(name) && cells.some(v => v != null)
    && cells.every(v => v == null || typeof v !== 'bigint' && Number.isFinite(Number(v)))
  return {
    name, kind: numeric ? 'numeric' as const : 'categorical' as const,
    values: cells.map(v => v == null ? null : numeric ? Number(v) : String(v)),
  }
}

const valuesOf = (b: IoBlock, name: string) => b.metadata?.columns.find((c) => c.name === name)?.values
const cellId = (value: number | bigint | string | boolean | null | undefined): string | null => (value === null || value === undefined || value === '' ? null : String(value))

/**
 * The owner feature axis of the first source. Numeric coordinates are decoded with the owner
 * `numericCoordinates` against the owner column count (never parsed from header text); text
 * labels stay logical labels on an index axis. The unit is the owner's: an unset unit is shown
 * as `unspecified`, never as an invented nm/cm-1.
 */
function featureAxis(block: IoBlock, nFeatures: number): { axis: number[]; axisUnit: string; labels?: string[]; names?: string[] } {
  const owner = block.feature_axes?.[0]?.[0]
  const headers = block.feature_headers?.[0] ?? []
  const headerUnit = block.header_units?.[0] ?? ''
  if (owner?.coordinates?.kind === 'numeric') {
    const axis = Array.from(numericCoordinates(owner.coordinates, nFeatures))
    const axisUnit = typeof owner.unit === 'string' && owner.unit ? owner.unit : headerUnit === 'text' || headerUnit === '' ? 'unspecified' : headerUnit
    // io reports a header row unless its header unit is `index`: the owner coordinates then name the columns
    return { axis, axisUnit, ...(headerUnit === 'index' ? {} : { names: axis.map(String) }) }
  }
  // text labels (or none): a logical index axis; the headers name the columns unless io reports no header row
  const labels = headers.length === nFeatures && headerUnit !== 'index' ? headers.map((h) => columnName(String(h))) : undefined
  return { axis: Array.from({ length: nFeatures }, (_, i) => i), axisUnit: 'index', ...(labels ? { labels, names: labels } : {}) }
}

// The same raw reference cell feeds the target picker and Predict. A missing
// cell has no value, even if the data buffer contains a finite placeholder.
function targetCell(block: IoBlock, column: IoTargetColumn, index: number, row: number): number | string | null {
  if (!column.block.validity[row]) return null
  const value = block.y!.data[row * block.y!.columns.length + index]
  if (column.kind !== 'classification_string') return value
  const label = block.y_categorical?.[column.name]?.categories?.[value]
  if (label === undefined) throw new Error(`nirs4all-io returned class code ${value} for target "${column.name}" without its label.`)
  return label
}

/**
 * Map io's `AssembledDataset` (per-partition feature/target blocks) onto the engine's
 * `MaterializedDataset`. X and the targets come from the owner's logical `data` with its
 * `validity` mask (missing cells become NaN, never 0, and are counted). EVERY column of the
 * row-major target table is kept (`targets`, with its owner kind and missing count); `y` is the
 * projection of one of them — `choice.target`, else the first owner target — and the target to
 * model is chosen when a run is launched. Refuses several feature sources, unknown partition
 * names and more than one held-out partition (no pooled score).
 *
 * Identity is io's declared `sample_index`: a declared sample key must be aligned in every
 * partition (else refusal, never a downgrade to positions); rows that repeat a sample id within
 * a partition need declared, unique observation ids (else refusal, nothing is synthesised);
 * with no declared key each row is its own sample, labelled positional. Task type and class
 * encoding follow the owner column kind (`data/targets.ts`). The caller keeps the original
 * record; this function only reads it.
 */
export function mapAssembledToMaterialized(full: AssembledFull, choice: IoProjectionChoice = {}, plan?: DatasetPlan | null): MaterializedDataset {
  const blockNames = Object.keys(full.blocks ?? {})
  const parts = full.partition_order ?? blockNames
  if (!parts.length) throw new Error('nirs4all-io returned no partitions to assemble.')
  if (parts.length !== blockNames.length || new Set(parts).size !== parts.length || parts.some((p) => !Object.hasOwn(full.blocks, p))) {
    throw new Error('nirs4all-io partition_order must name every assembled partition exactly once.')
  }
  // n_sources inventories feature tables across all partitions. train_x/test_x
  // are separate owner sources, but each partition can still have one view.
  for (const p of parts) {
    const count = full.blocks[p].x?.length ?? 0
    if (count > 1) throw new Error(`nirs4all-io assembled ${count} feature sources in partition "${p}"; Web models one source and has no source selection, so it refuses instead of keeping the first. Declare a single feature source in the dataset spec.`)
    if (full.blocks[p].n_samples > 0 && count !== 1) throw new Error(`No spectra found — nirs4all-io partition "${p}" requires exactly one feature matrix.`)
  }
  const used = parts.filter((p) => (full.blocks[p].x?.[0]?.n_rows ?? 0) > 0)
  if (!used.length) throw new Error('No spectra found — every assembled partition was empty.')
  const first = full.blocks[used[0]]
  const x0 = first.x[0]
  if (!x0.n_cols) throw new Error('No spectra found — nirs4all-io assembled no feature columns.')
  const nFeatures = x0.n_cols
  const { axis, axisUnit, labels: featureNames } = featureAxis(full.blocks[used[0]], nFeatures)
  const featureLayout = (b: IoBlock) => JSON.stringify([
    b.feature_headers[0] ?? [], b.header_units[0] ?? null, b.representation_ids?.[0] ?? null,
    b.feature_axes?.[0]?.map((a) => {
      const c = a.coordinates
      return [a.name, a.unit, c?.kind ?? null, c?.kind === 'numeric' ? [c.count, c.data_bytes_hex] : c?.values ?? null]
    }) ?? null,
  ])
  const layout = featureLayout(first)
  for (const p of used) {
    const b = full.blocks[p]
    if (b.x[0].n_cols !== nFeatures) throw new Error(`nirs4all-io partition "${p}" has ${b.x[0].n_cols} features, expected ${nFeatures}.`)
    if (featureLayout(b) !== layout) throw new Error(`nirs4all-io partition "${p}" has incompatible ordered feature headers, axes, units or representation; Web refuses to realign columns.`)
  }

  // partitions: closed role mapping, one held-out set only
  const roles = new Map(used.map((p) => [p, classifyIoPartition(p)]))
  const heldOut = used.filter((p) => roles.get(p) === 'test')
  if (heldOut.length > 1) {
    throw new Error(`nirs4all-io assembled ${heldOut.length} held-out partitions (${heldOut.map((p) => `"${p}"`).join(', ')}); Web would pool them into one score, so it refuses. Keep a single held-out partition in the dataset spec.`)
  }

  // targets: every column of the owner target table, the same columns in every partition that has one
  const targetBlocks = used.filter((p) => full.blocks[p].y)
  const columns = targetBlocks.length ? full.blocks[targetBlocks[0]].y!.columns : []
  const names = columns.map((c) => c.name)
  const signature = (b: IoBlock) => b.y!.columns.map((c) => c.name).join('\u0001')
  const differing = targetBlocks.find((p) => signature(full.blocks[p]) !== signature(full.blocks[targetBlocks[0]]))
  if (differing !== undefined) {
    throw new Error(`nirs4all-io assembled different target columns in partitions "${targetBlocks[0]}" (${names.join(', ')}) and "${differing}" (${full.blocks[differing].y!.columns.map((c) => c.name).join(', ')}); the target files must carry the same columns in the same order`)
  }
  // A column io read as numbers in one partition and as text labels in another (a stray text cell)
  // is one inconsistent target, not a reason to refuse the dataset: it is kept, flagged, without values.
  const kindLabel = (kind: IoTargetColumn['kind']) => (kind === 'classification_string' ? 'text labels' : 'numbers')
  const issues = columns.map((c, t) => {
    const other = targetBlocks.find((p) => kindLabel(full.blocks[p].y!.columns[t].kind) !== kindLabel(c.kind))
    return other === undefined ? undefined
      : `nirs4all-io read it as ${kindLabel(c.kind)} in partition "${targetBlocks[0]}" and as ${kindLabel(full.blocks[other].y!.columns[t].kind)} in "${other}"`
  })
  if (new Set(names).size !== names.length) throw new Error(`nirs4all-io assembled target columns with a repeated name (${names.join(', ')}); Web cannot tell them apart.`)
  if (choice.target !== undefined && !names.includes(choice.target)) {
    throw new Error(`"${choice.target}" is not a target nirs4all-io assembled (${names.join(', ') || 'no target'}).`)
  }

  // identity: io's declared sample_index columns; a declared key must be aligned everywhere
  const provenance = full.identity?.provenance
  const sampleColumn = provenance?.sample_id ?? undefined
  const observationColumn = provenance?.observation_id ?? undefined
  for (const [kind, column] of [['sample-id key', sampleColumn], ['observation-id', observationColumn]] as const) {
    if (column === undefined) continue
    const bad = used.find((p) => valuesOf(full.blocks[p], column)?.length !== full.blocks[p].x[0].n_rows)
    if (bad !== undefined) {
      throw new Error(`nirs4all-io declared the ${kind} "${column}" but partition "${bad}" does not carry it aligned with its ${full.blocks[bad].x[0].n_rows} rows; Web refuses to fall back to row positions for a declared identity.`)
    }
  }
  const declaredSample = sampleColumn !== undefined
  const declaredObservation = observationColumn !== undefined

  let nSamples = 0
  for (const p of used) nSamples += full.blocks[p].x[0].n_rows
  const X = new Float64Array(nSamples * nFeatures)
  const targets: DatasetTarget[] = columns.map((c, t) => ({
    // numbers everywhere but classes in one partition only: plain numbers (the task type is inferred from the values)
    name: c.name, kind: issues[t] || targetBlocks.some((p) => full.blocks[p].y!.columns[t].kind !== c.kind) ? 'numeric' : c.kind,
    values: new Float64Array(nSamples).fill(NaN), missing: 0,
    ...(c.kind === 'classification_string' && !issues[t] ? { labels: new Array<string>(nSamples).fill('') } : {}),
    ...(issues[t] ? { issue: issues[t] } : {}),
  }))
  const partitions: Partition[] = []
  const partitionNames: string[] = []
  const sampleIds: string[] = []
  const observationIds: (string | null)[] = []
  let off = 0
  for (const p of used) {
    const b = full.blocks[p]
    const xm = b.x[0]
    const rows = xm.n_rows
    const cells = rows * nFeatures
    if (xm.data.length !== cells || xm.validity?.length !== cells) {
      throw new Error(`nirs4all-io partition "${p}" returned a feature matrix without its logical data and validity mask (${xm.data.length} values, ${xm.validity?.length ?? 'no'} mask entries for ${cells} cells).`)
    }
    // IO returns row-major Float64 values. The mask remains authoritative for
    // retained records whose missing cells contain placeholders.
    X.set(xm.data, off * nFeatures)
    for (let i = xm.validity.indexOf(false); i !== -1; i = xm.validity.indexOf(false, i + 1)) {
      X[off * nFeatures + i] = NaN
    }

    // every owner target column, under its own validity mask; a partition without targets stays missing
    const width = b.y?.columns.length ?? 0
    b.y?.columns.forEach((column, t) => {
      if (b.y!.data.length !== rows * width || column.block.validity.length !== rows) {
        throw new Error(`nirs4all-io partition "${p}" returned a target table that does not match its ${rows} rows.`)
      }
      if (issues[t]) return // inconsistent across partitions: no value is read from either reading
      for (let r = 0; r < rows; r++) {
        const value = targetCell(b, column, t, r)
        if (typeof value === 'string') targets[t].labels![off + r] = value
        else if (value !== null) targets[t].values[off + r] = value
      }
    })
    const ids = declaredSample ? valuesOf(b, sampleColumn!)! : undefined
    const observations = declaredObservation ? valuesOf(b, observationColumn!)! : undefined
    for (let r = 0; r < rows; r++) {
      partitions.push(roles.get(p)!)
      partitionNames.push(p)
      if (ids) {
        const id = cellId(ids[r])
        if (id === null) throw new Error(`Sample id column "${sampleColumn}" is empty at row ${r + 1} of partition "${p}".`)
        sampleIds.push(id)
      } else sampleIds.push(`${p}#${r}`)
      if (observations) observationIds.push(cellId(observations[r]))
    }
    off += rows
  }
  for (const target of targets) {
    target.missing = target.labels ? target.labels.filter((label) => label === '').length : Array.from(target.values).filter((v) => !Number.isFinite(v)).length
  }

  // An inference decision describes one target. Never apply the first column's
  // task to other columns, or read text labels as measured class codes.
  const task = full.task_type === 'auto' ? plan?.task_type?.value : full.task_type
  if (targets.length === 1 && !targets[0].issue && targets[0].missing < nSamples) {
    if (task === 'binary' || task === 'multiclass' || (task === 'regression' && targets[0].kind === 'numeric')) {
      targets[0].taskType = task
    }
  }

  // A physical sample scanned several times is one sample id in one partition: the scans are
  // distinguished only by io's declared observation id, which must be present and unique.
  const seen = new Set<string>()
  const repeated: string[] = []
  sampleIds.forEach((id, i) => {
    const key = JSON.stringify([partitionNames[i], id])
    if (seen.has(key)) repeated.push(`"${id}" in "${partitionNames[i]}"`)
    seen.add(key)
  })
  if (declaredSample && repeated.length) {
    if (!declaredObservation || observationIds.some((id) => id === null)) {
      throw new Error(`Sample id "${sampleColumn}" repeats (${[...new Set(repeated)].slice(0, 3).join(', ')}) but nirs4all-io declares ${declaredObservation ? `an empty observation id in "${observationColumn}"` : 'no observation id'} (sample_index.observation_id). Every repeated scan needs its own declared observation id; Web will not invent one from row positions. Declare the observation column in the dataset spec.`)
    }
    const pairs = new Set<string>()
    for (let i = 0; i < sampleIds.length; i++) {
      const pair = JSON.stringify([partitionNames[i], sampleIds[i], observationIds[i]])
      if (pairs.has(pair)) throw new Error(`Observation id "${observationIds[i]}" is declared twice for sample "${sampleIds[i]}" in partition "${partitionNames[i]}"; the observation ids of one sample must be distinct.`)
      pairs.add(pair)
    }
  }

  // per-sample metadata (including declared relation roles): non-key columns nirs4all-io already parsed,
  // aligned to X's row order (same partition iteration, same empty-block skip).
  const metaSchema: string[] = []
  for (const p of used) {
    for (const c of full.blocks[p].metadata?.columns ?? []) {
      if (!(declaredSample && c.name === sampleColumn) && !metaSchema.includes(c.name)) metaSchema.push(c.name)
    }
  }
  const metadata = metaSchema.length
    ? metaSchema.map((nameCol) => {
        const vals: (number | bigint | string | boolean | null)[] = []
        for (const p of used) {
          const col = (full.blocks[p].metadata?.columns ?? []).find((c) => c.name === nameCol)
          for (let r = 0; r < full.blocks[p].x[0].n_rows; r++) vals.push(col ? col.values[r] ?? null : null)
        }
        return metadataColumn(nameCol, vals)
      })
    : undefined
  const groupColumn = provenance?.group_id ?? groupColumnOf(metadata ?? [])
  const groupIds = groupColumn && used.flatMap(p => {
    const block = full.blocks[p]
    const cells = valuesOf(block, groupColumn)
    return Array.from({ length: block.x[0].n_rows }, (_, row) => cellId(cells?.[row]))
  })

  // targetless spectra are allowed (explore / predict-only); the engine refuses
  // to train without targets, so an all-NaN y never silently produces a model.
  const missing = incompleteOf({ X, nSamples, nFeatures })
  const dataset: MaterializedDataset = {
    X, nSamples, nFeatures, axis, axisUnit, ...(featureNames ? { featureNames } : {}),
    y: new Float64Array(nSamples).fill(NaN), yRaw: new Float64Array(nSamples).fill(NaN), labelsRaw: new Array<string>(nSamples).fill(''),
    targetName: 'target', taskType: 'regression', classes: undefined,
    ...(targets.length ? { targets } : {}),
    ...(missing.cells ? { missingFeatures: { cells: missing.cells, rows: missing.nRows, columns: missing.nColumns } } : {}),
    sampleIds, ...(declaredSample ? { sampleIdColumn: sampleColumn } : {}), partitions, partitionNames,
    ...(heldOut.length ? { heldOutName: heldOut[0] } : {}),
    ...(declaredObservation ? { observationIds } : {}),
    identity: {
      basis: declaredSample ? 'declared' : 'positional',
      ...(declaredSample ? { sampleIdColumn: sampleColumn } : { reason: 'nirs4all-io declared no sample-id key (sample_index): each row is its own sample, identified by partition and row position' }),
      ...(declaredObservation ? { observationIdColumn: observationColumn } : {}),
      ...(groupColumn !== undefined ? { groupColumn } : {}),
    },
    metadata, ...metadataRelations(metadata), ...(groupIds && { groupIds }),
  }
  // the view target: the requested column, else the first usable owner target (visible and changeable in every view)
  return targets.length ? selectDatasetTarget(dataset, choice.target ?? (targets.find((target) => !target.issue) ?? targets[0]).name) : dataset
}

// Replicate ordinals such as Rep label scans. The sample column comes from
// IO's assembled dataset declaration or a later choice in the editor.
function assemblySpecOf(spec: DatasetSpec): DatasetSpec {
  const { repetition: _inferred, ...assemblySpec } = spec
  if (assemblySpec.sample_index && typeof assemblySpec.sample_index === 'object') {
    const { repetition_id: _scan, ...sampleIndex } = assemblySpec.sample_index as Record<string, unknown>
    assemblySpec.sample_index = sampleIndex
  }
  if (assemblySpec.params !== undefined) assemblySpec.params = keepMissingValues(assemblySpec.params as Record<string, unknown>)
  if (assemblySpec.sources) assemblySpec.sources = assemblySpec.sources.map((source) => (source.params ? { ...source, params: keepMissingValues(source.params) } : source))
  return assemblySpec
}

/** Loading is lossless: io's undecided NA policy (`auto`, which aborts on a missing feature value) is
 *  asked as io's `ignore`, so missing cells are kept under the owner validity mask and counted, and no
 *  row or column is dropped at load. A policy the spec declares explicitly is left as declared. What a
 *  run does with missing values is the user's launch choice (`data/targets.ts`). */
function keepMissingValues(params: Record<string, unknown>): Record<string, unknown> {
  const na = params.na
  if (!na || typeof na !== 'object' || (na as { policy?: unknown }).policy !== 'auto') return params
  return { ...params, na: { ...na, policy: 'ignore' } }
}

// A page accepts the resolved spec and the original bytes. Decoded instrument
// records and observation keys of repeated scans require IO's assembled view.
async function readFiles(spec: DatasetSpec, decoded: DecodedFile[], files: NamedFile[], assembled = false): Promise<Dataset | AssembledFull> {
  const { io } = await load_data_io_wasm()
  if (files.length && !assembled && !decoded.length && !spec.sample_index) {
    // The merged Core view keeps one header and column kind.
    const sources = spec.sources ?? []
    const separateFeatures = sources.filter(s => s.role === 'features').length > 1
    const inspect = sources.filter(s => s.role !== 'features' || separateFeatures)
    const inputs = files.filter(f => inspect.some(s => s.input === f.name))
    const tables: TableDescription[] = inputs.length ? io.describeTables(inputs, {
      params: Object.fromEntries(inspect.map(s => [String(s.input), s.params ?? {}])),
    }) : []
    const layouts = (role: string) => new Set(tables.filter(t => sources.some(s => s.role === role && s.input === t.name))
      .map(t => JSON.stringify(t.columns.map(c => role === 'targets' ? [c.name, c.dtype] : c.name))))
    // Web also accepts copies with independent targets. Their parent keys
    // must survive ingestion, while the Core file record reserves origin_id.
    const copies = tables.some(t => t.columns.some(c => c.name.toLowerCase() === 'origin_id'))
    if (!copies && layouts('targets').size <= 1 && layouts('features').size <= 1 && layouts('mixed').size <= 1) {
      const metadata = tables.filter(t => sources.some(s => s.role === 'metadata' && s.input === t.name))
      return openDataset(spec, null, { files, groups: groupColumnOf(metadata.flatMap(t => t.columns)) })
    }
  }
  const records = recordSets(decoded)
  const sources = new Set(records.map(r => r.source))
  return io.assembleDataset(files.filter(f => !sources.has(f.name)), records, JSON.stringify(spec))
}

export async function fileView(source: Dataset | AssembledFull, choice: IoProjectionChoice = {}, plan?: DatasetPlan | null): Promise<MaterializedDataset> {
  if ('blocks' in source) return mapAssembledToMaterialized(source, choice, plan)
  const info = await dataset_summary(source)
  if (info.n_sources !== 1) throw new Error('Web models one feature source. Declare a single feature source in the dataset spec.')
  const { num_features: nFeatures, num_samples: nSamples } = info
  const headers = info.sources[0]
  const names: string[] | undefined = !headers.counted && headers.headers?.length === nFeatures ? headers.headers : undefined
  // IO can supply numeric coordinates without a unit. Ask Core for the
  // coordinates in this case too. An anonymous column index stays anonymous.
  const coordinates = headers.unit || names?.every(name => name.trim() && Number.isFinite(Number(name)))
  const axis = coordinates ? await bands(source) : Array.from({ length: nFeatures }, (_, i) => i)
  const axisUnit = coordinates ? headers.unit ?? 'unspecified' : 'index'
  const featureNames = coordinates ? undefined : names?.map(columnName)
  // Keep the existing IO block display order (test before train) while
  // addressing every column by the same Core position.
  const owner = await rows(source)
  const order = owner.position.slice().sort((a, b) => String(owner.partition[a]).localeCompare(String(owner.partition[b])))
  const partitionNames = order.map(i => String(owner.partition[i]))
  const partitions = partitionNames.map(classifyIoPartition)
  const held = [...new Set(partitionNames.filter((_, i) => partitions[i] === 'test'))]
  if (held.length > 1) throw new Error('Web cannot pool multiple held-out partitions into one score.')
  const positions = new Map<string, number>()
  const sampleIds = partitionNames.map(p => {
    const row = positions.get(p) ?? 0
    positions.set(p, row + 1)
    return `${p}#${row}`
  })
  const options = declarations(source)
  const ids = order.map(i => String(owner.sample[i]))
  const display = new Map(ids.map((id, i) => [id, sampleIds[i]]))
  const folds = options.folds?.map((f, index) => ({
    foldId: index, ownerId: f.fold_id, trainSampleIds: f.train_sample_ids.map(id => display.get(id)!),
    valSampleIds: f.validation_sample_ids.map(id => display.get(id)!),
  }))
  const spectra = await x(source)
  const X = Float64Array.from(order.flatMap(i => spectra[i]), v => v ?? NaN)
  const missing = incompleteOf({ X, nSamples, nFeatures })
  const raw = await y(source, { y: 'raw' })
  const targets = info.target_names.map((name: string, index: number): DatasetTarget => {
    const cells = order.map(i => raw[i][index])
    const text = cells.some(v => typeof v === 'string')
    const task = plan?.task_type?.value ?? info.task_type
    return {
      name, kind: text ? 'classification_string' : 'numeric',
      values: Float64Array.from(cells, v => typeof v === 'number' ? v : NaN),
      missing: cells.filter(v => v == null || v === '').length,
      ...(text && { labels: cells.map(v => String(v ?? '')) }),
      ...(info.num_targets === 1 && ['binary', 'multiclass', 'regression'].includes(task) && { taskType: task }),
    }
  }) as DatasetTarget[]
  const columns = await readMetadata(source)
  const metadata = Object.entries(columns).map(([name, cells]) => {
    return metadataColumn(name, order.map(i => cells[i] ?? null))
  })
  // The record holds the actual groups, including explicit row labels and
  // reserved names. Keep missing cells visible for Train/Test validation.
  const groups: string[] | undefined = source.toJSON().dataset.groups?.values
  const groupColumn: string | undefined = info.groups_column ?? (groups ? undefined : groupColumnOf(metadata))
  const labels = groupColumn ? columns[groupColumn] : undefined
  const values = groups ?? labels
  const groupIds = values && order.map(i => labels && cellId(labels[i]) === null ? null : cellId(values[i]))
  const ds: MaterializedDataset = {
    X, nSamples, nFeatures, axis, axisUnit, featureNames,
    y: new Float64Array(nSamples).fill(NaN), yRaw: new Float64Array(nSamples).fill(NaN), labelsRaw: Array(nSamples).fill(''),
    targetName: 'target', taskType: 'regression', sampleIds, partitions, partitionNames, heldOutName: held[0],
    identity: { basis: 'positional', ...(groupColumn && { groupColumn }), reason: 'nirs4all-io declared no sample-id key (sample_index): each row is its own sample, identified by partition and row position' },
    ...(metadata.length && { metadata, ...metadataRelations(metadata) }),
    ...(groupIds && { groupIds }),
    ...(targets.length && { targets }),
    ...(missing.cells && { missingFeatures: { cells: missing.cells, rows: missing.nRows, columns: missing.nColumns } }),
  }
  const view = targets.length ? selectDatasetTarget(ds, choice.target ?? targets[0].name) : ds
  if (folds?.length) view.folds = folds
  if (options.repetition) view.repetition = options.repetition
  // A record saved without its group declaration cannot be reused for a grouped run.
  if ((!groupIds || groups) && targets.length === 1 && partitions.every((p, i) => p === partitionNames[i])) {
    rememberInput(view, source, options, ids)
  }
  return view
}

function resolvedSpecOf(plan: DatasetPlan | null | undefined): DatasetSpec {
  const spec = plan?.resolved_spec
  if (!spec) throw new Error(`nirs4all-io produced no DatasetSpec to assemble${plan?.warnings?.length ? ` (${plan.warnings.join('; ')})` : ''} — check the uploaded files.`)
  if (plan?.blocked) throw new Error(`nirs4all-io blocked the inferred DatasetSpec${plan.warnings?.length ? ` (${plan.warnings.join('; ')})` : ''}; resolve it before assembling.`)
  return spec
}

/** A replacement of missing spectral values nirs4all-io supports: within each spectrum (the previous
 *  or next wavelength) or a constant. io refuses statistics across samples (`mean`, `median`). */
export interface SpectraFill { method: 'forward_fill' | 'backward_fill' | 'value'; value?: number }

/**
 * The spectra of a loaded dataset with their missing values replaced BY nirs4all-io: the retained
 * inputs are assembled again under io's `replace` NA policy on the feature and mixed sources, which io
 * applies to feature columns only (targets and metadata keep their missing values). Web computes no replacement value; it checks that io returned
 * the same rows and columns and hands the matrix to the run's own view (`prepareRunDataset`). A cell
 * io could not replace (nothing before/after it in its spectrum) stays NaN and is reported there.
 */
export async function replaceMissingSpectra(dataset: MaterializedDataset, fill: SpectraFill): Promise<Float64Array> {
  const retained = ioRetainedOf(dataset)
  if (!retained) throw new Error('Missing spectral values can be replaced only in a dataset nirs4all-io assembled in this session; reload the files, or remove the affected samples.')
  if (fill.method === 'value' && !Number.isFinite(fill.value)) throw new Error('Enter the number that replaces the missing spectral values.')
  const na = { policy: 'replace', fill: { method: fill.method, ...(fill.method === 'value' ? { fill_value: fill.value } : {}) } }
  const spec: DatasetSpec = {
    ...retained.spec,
    // a `mixed` source (spectra and targets in one table) gets the policy too: io applies it to its
    // feature columns only and leaves target and metadata columns untouched
    sources: retained.spec.sources?.map((source) => (source.role === 'features' || source.role === 'mixed' ? { ...source, params: { ...source.params, na } } : source)),
  }
  let replaced: MaterializedDataset
  try {
    replaced = await fileView(await readFiles(spec, retained.analysis.decoded, retained.inputs))
  } catch (e) {
    throw new Error(`nirs4all-io could not replace the missing spectral values: ${cause(e)}.`)
  }
  if (replaced.nSamples !== dataset.nSamples || replaced.nFeatures !== dataset.nFeatures || replaced.sampleIds.some((id, row) => id !== dataset.sampleIds[row])) {
    throw new Error('nirs4all-io returned different rows or columns when replacing the missing spectral values; the run was not started.')
  }
  return replaced.X
}

/** io could not assemble these inputs, or Web cannot represent the record io assembled.
 *  The complete input bytes, the io analysis and — when io did assemble — the original record and
 *  spec are kept here unchanged for the host; Web never assembles delimited text locally instead. */
export class IoIngestionRefusal extends Error {
  constructor(
    message: string,
    readonly inputs: NamedFile[],
    readonly analysis: Analysis | null,
    readonly retained?: IoRetained,
  ) {
    super(message)
    this.name = 'IoIngestionRefusal'
  }
}

/** The cause of a refusal as one clause: no trailing period (the sentence around it supplies one). */
const cause = (e: unknown): string => (e instanceof Error ? e.message : String(e)).trim().replace(/\.+$/, '')

/** Ingest uploaded or bundled files through Formats + IO: the one active dataset entry. */
export async function ingestFiles(
  files: NamedFile[],
  name: string,
  choice: IoProjectionChoice = {},
  inference?: InferOptions,
): Promise<{ dataset: MaterializedDataset; name: string; analysis: Analysis; retained: IoRetained }> {
  const analysis = await analyzeFiles(files, inference)
  const failed = analysis.decoded.filter((d) => !d.ok).map((d) => `${d.file}: ${d.error}`)
  const unchanged = `The ${files.length} input file${files.length === 1 ? ' is' : 's are'} kept unchanged`
  // two different refusals: io could not assemble the inputs, or io did and Web cannot represent its record
  const notAssembled = (e: unknown, retained?: IoRetained) => new IoIngestionRefusal(
    retained
      ? `Web cannot load the dataset nirs4all-io assembled: ${cause(e)}. ${unchanged}.`
      : `nirs4all-io could not assemble this dataset: ${cause(e)}${failed.length ? ` (not decoded: ${failed.join('; ')})` : ''}. ${unchanged}; Web does not assemble them locally.`,
    files,
    analysis,
    retained,
  )
  let spec: DatasetSpec
  let record: Dataset | AssembledFull
  try {
    spec = assemblySpecOf(resolvedSpecOf(analysis.plan))
    record = await readFiles(spec, analysis.decoded, files)
  } catch (e) {
    throw notAssembled(e)
  }
  const retained: IoRetained = { inputs: files, analysis, spec, record: 'blocks' in record ? record : record.record }
  if (!('blocks' in record)) retained.options = declarations(record)
  try {
    const dataset = rehydrateIoRetained(await fileView(record, choice, analysis.plan), retained)
    if (!('blocks' in record) && record.warnings.length) dataset.ioWarnings = [...record.warnings]
    return { dataset, name: datasetSpecInputName(analysis.plan) ?? name, analysis, retained }
  } catch (e) {
    throw notAssembled(e, retained)
  }
}

// --- prediction matrices ----------------------------------------------------
// A new-spectra file for Predict is read by nirs4all-io like any table: io decides delimiter,
// header row, numeric axis and the roles of the columns; Web only checks the owner's output against
// the model contract (its feature count) and reports the owner's header/positional outcome.

/** Predict input read from the owner record. `featureNames` are present only when io reports a
 *  header row (numeric headers as the owner axis coordinates, text headers as labels); a header-less
 *  file is positional. `autoY` is the single reference column io (or the explicit trailing-column
 *  contract below) assigned, as strings. */
export interface PredictionInput {
  X: Float64Array
  nSamples: number
  nFeatures: number
  featureNames?: string[]
  autoY: string[] | null
  /** the complete original evidence (record, spec, analysis, input bytes) */
  retained: IoRetained
}

function referenceLabels(ds: MaterializedDataset): string[] | null {
  if (!ds.targets?.length) return null
  if (ds.targets.length > 1) throw new Error(`The file carries ${ds.targets.length} reference columns (${ds.targets.map(t => t.name).join(', ')}); Predict scores one target. Keep a single reference column.`)
  return ds.labelsRaw!
}

async function bytesOf(file: Blob & { name?: string }): Promise<NamedFile> {
  return { name: file.name ?? 'prediction.csv', bytes: new Uint8Array(await file.arrayBuffer()) }
}

/** Read one prediction matrix through IO with the model's declared feature width.
 *  All columns are features, except an optional trailing reference column. Configure these
 *  roles before assembly; dataset-inference target guesses are not the prediction contract. */
export async function readPredictionFile(blob: Blob & { name?: string }, nFeatures: number, hasHeader?: boolean): Promise<PredictionInput> {
  const file = await bytesOf(blob)
  const inputs = [file]
  const loadingParams = hasHeader === undefined ? {} : { has_header: hasHeader }
  const analysis = await analyzeFiles(inputs, hasHeader === undefined ? {} : { file_params: { [file.name]: { has_header: hasHeader } } })
  const refuse = (e: unknown, retained?: IoRetained) => new IoIngestionRefusal(
    retained
      ? `Web cannot use the prediction file nirs4all-io read: ${cause(e)}. The input file is kept unchanged.`
      : `nirs4all-io could not read the prediction file: ${cause(e)}. The input file is kept unchanged; Web does not parse it locally.`, inputs, analysis, retained)
  let spec: DatasetSpec
  let record: Dataset | AssembledFull
  try {
    if (hasHeader === undefined && analysis.plan?.params?.[file.name]?.header_ambiguous === true) {
      throw new Error(analysis.plan.warnings?.find((warning) => warning.includes('header_ambiguous') && warning.includes(file.name)))
    }
    spec = assemblySpecOf(resolvedSpecOf(analysis.plan))
    if (TABULAR_TEXT.test(file.name)) {
      const [source, ...others] = spec.sources ?? []
      if (!source || others.length) throw new Error('Predict requires one declared feature matrix source.')
      const { io } = await load_data_io_wasm()
      const params = source.params ?? {}
      const [table] = io.describeTables(inputs, { params: { [file.name]: { ...params, ...loadingParams } } })
      if (!table?.readable || table.refusal) throw new Error(table?.refusal ?? 'IO could not inspect the prediction table.')
      const width = table.n_cols
      if (width !== nFeatures && width !== nFeatures + 1) {
        throw new Error(`Column count mismatch: the file has ${width} columns but the model expects ${nFeatures} features (or ${nFeatures + 1} with a trailing reference column).`)
      }
      // Inspection always uses NA=ignore; retain the assembly's original NA policy.
      const { na: _inspectionNa, ...readerParams } = table.params
      spec = {
        ...spec,
        sources: [{ ...source, role: width === nFeatures ? 'features' : 'mixed', params: { ...params, ...readerParams }, columns: [
          { role: 'features', select: Array.from({ length: nFeatures }, (_, i) => i) },
          ...(width === nFeatures + 1 ? [{ role: 'targets', select: nFeatures }] : []),
        ] }],
      }
    }
    record = await readFiles(spec, analysis.decoded, inputs)
  } catch (e) {
    throw refuse(e)
  }
  const retained: IoRetained = { inputs, analysis, spec, record: 'blocks' in record ? record : record.record }
  try {
    const ds = await fileView(record)
    if (ds.nFeatures !== nFeatures) throw new Error(`Column count mismatch: the file has ${ds.nFeatures} feature columns but the model expects ${nFeatures} features (or ${nFeatures + 1} with a trailing reference column).`)
    const i = ds.X.findIndex(Number.isNaN)
    if (i !== -1) throw new Error(`Missing value at row ${Math.floor(i / nFeatures) + 1}, column ${(i % nFeatures) + 1}.`)
    const featureNames = ds.featureNames ?? (ds.axisUnit !== 'index' ? ds.axis.map(String) : undefined)
    return { X: ds.X, nSamples: ds.nSamples, nFeatures, featureNames, autoY: referenceLabels(ds), retained }
  } catch (e) {
    throw refuse(e, retained)
  }
}

/** Read a separate reference file (one value per prediction row) as the target of the SAME prediction
 *  matrix: the retained spec is re-assembled with the reference file as a second, positionally joined
 *  targets source. The reference file's own delimiter/header/decimal are io's inference for that file. */
export async function readReferenceFile(matrix: PredictionInput, blob: Blob & { name?: string }): Promise<string[]> {
  const file = await bytesOf(blob)
  const { retained } = matrix
  const own = await analyzeFiles([file])
  const params = own.plan?.resolved_spec?.sources?.[0]?.params
  const [source, ...others] = retained.spec.sources ?? []
  if (!source || others.length) throw new Error('The prediction file was assembled from several sources; a separate reference file cannot be joined to it.')
  const { sample_index: _index, ...spec } = retained.spec
  const { key: _key, ...featuresSource } = source
  const joined: DatasetSpec = {
    ...spec,
    sources: [
      // io's own target column of the prediction file, if any, is not the reference now
      { ...featuresSource, ...(featuresSource.columns ? { columns: featuresSource.columns.map((c) => (c.role === 'targets' ? { ...c, role: 'metadata' } : c)) } : {}) },
      { id: 'reference', role: 'targets', input: file.name, ...(params ? { params } : {}) },
    ],
  }
  let record: Dataset | AssembledFull
  try {
    record = await readFiles(joined, retained.analysis.decoded, [...retained.inputs, file], typeof retained.record !== 'string')
  } catch (e) {
    throw new IoIngestionRefusal(`nirs4all-io could not join the reference file to the ${matrix.nSamples} prediction rows: ${cause(e)}. Both files are kept unchanged.`, [...retained.inputs, file], retained.analysis, { ...retained, spec: joined })
  }
  if ('blocks' in record && Object.values(record.blocks).some(b => b.y && b.y.data.length !== matrix.nSamples * b.y.columns.length)) throw new Error('nirs4all-io returned a reference column that does not match the prediction rows.')
  const labels = referenceLabels(await fileView(record))
  if (!labels) throw new Error('nirs4all-io found no reference values in the file.')
  return labels
}
