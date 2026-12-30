import { lazy, Suspense, useMemo, useState } from 'react'
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Scatter,
  ScatterChart as RScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  Activity,
  BarChart3,
  LineChart as LineChartIcon,
  ScatterChart as ScatterIcon,
  Settings2,
  Table2,
} from 'lucide-react'
import { fmt, spectralCoordinate } from '@/lib/format'
import type { MaterializedDataset, PipelineDSL } from '@/engine/types'
import type { DatasetViewProps } from '@/components/contracts'
import { Badge } from '@/app/components/ui/badge'
import { Button } from '@/app/components/ui/button'
import { Card } from '@/app/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs'
import { CHART, histogram } from './_helpers'
import { physicalIdentity } from '@/engine/relations'
import { hasTarget, missingTargetCount } from '@/engine/partition'
import { textLabelsAmongNumbers } from '@/data/targets'
import { TargetSelect, targetCoverage } from './TargetSelect'
import { useDatasetPreview } from './useDatasetPreview'
import {
  buildSpectraChart,
  CLASS_PALETTE,
  continuousColor,
  PARTITION_COLOR,
  PREVIEW_OPS,
  type PartitionFilter,
  type PreviewOp,
  type ViewMode,
} from './preview'

const CHART_HEIGHT = 320

function SectionIcon({ children }: { children: React.ReactNode }) {
  return (
    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent text-brand-teal">
      {children}
    </span>
  )
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-muted/40 px-4 py-3">
      <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="mt-1 font-mono text-sm font-semibold text-foreground">{value}</div>
    </div>
  )
}

function Chip({ label, value }: { label: string; value: string }) {
  return (
    <Badge variant="outline" className="gap-1.5 font-mono">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-foreground">{value}</span>
    </Badge>
  )
}

/** A compact segmented pill control. */
function Segmented<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string }[]
  ariaLabel: string
}) {
  return (
    <div role="group" aria-label={ariaLabel} className="inline-flex rounded-full border border-border bg-muted/40 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={
            'rounded-full px-2.5 py-1 text-xs font-medium transition-colors ' +
            (value === o.value
              ? 'bg-card text-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground')
          }
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{children}</span>
}

/**
 * Dataset inspector / mini-playground: spectra with live preprocessing preview
 * (raw / processed / both / difference), owner PCA and native CV fold colours.
 * Only display summaries run here; preprocessing/PCA/folds use the owner worker.
 */
export function DatasetView({ ds, summary, onOpenConfig, cv, pipeline, onSelectTarget }: DatasetViewProps) {
  const [tab, setTab] = useState('spectra')
  const [filter, setFilter] = useState<PartitionFilter>('all')
  const [opId, setOpId] = useState('none')
  const [viewMode, setViewMode] = useState<ViewMode>('processed')

  const coordinate = spectralCoordinate(summary.axisUnit)
  const title = coordinate.charAt(0).toUpperCase() + coordinate.slice(1)
  const axisLabel = summary.axisUnit === 'index' ? 'Feature index (positional axis)' : `${title} (${summary.axisUnit})`
  const hasTest = summary.nTest > 0
  const isReg = ds.taskType === 'regression'

  const op = useMemo<PreviewOp>(() => PREVIEW_OPS.find((o) => o.id === opId) ?? PREVIEW_OPS[0], [opId])
  const preview = useDatasetPreview(ds, 'preprocess', Boolean(op.type), op.type ? op : null)
  const processed = preview.processed
  const identitySummary = useMemo(() => {
    try {
      const identity = physicalIdentity(ds)
      return { count: identity.physicalKey === 'row' ? null : identity.handles.length, positional: identity.physicalKey === 'row', error: null }
    } catch (error) { return { count: null, positional: false, error: error instanceof Error ? error.message : String(error) } }
  }, [ds])
  const effectiveMode: ViewMode = op.type ? viewMode : 'original'
  const showSpectra = !op.type || effectiveMode === 'original' || processed !== null
  const spectra = useMemo(
    () => buildSpectraChart(ds, ds.axis, processed, effectiveMode, filter, 50),
    [ds, processed, effectiveMode, filter],
  )

  const targetBins = useMemo(() => (isReg ? histogram(Array.from(ds.y), 24) : []), [ds, isReg])
  const targets = ds.targets ?? []
  const activeTarget = targets.find((target) => target.name === ds.targetName)
  const missingViewTargets = useMemo(() => Array.from({ length: ds.nSamples }, (_, row) => row).filter((row) => !hasTarget(ds, row)).length, [ds])
  const textAmongNumbers = activeTarget ? textLabelsAmongNumbers(activeTarget) : []

  const partitionOptions: { value: PartitionFilter; label: string }[] = hasTest
    ? [{ value: 'all', label: 'All' }, { value: 'train', label: 'Train' }, { value: 'test', label: 'Test' }]
    : [{ value: 'all', label: 'All' }]

  return (
    <Card className="gap-0 overflow-hidden p-6" data-testid="n4a-dataset-view">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
        <div className="flex items-center gap-3">
          <SectionIcon>
            <Table2 className="h-4 w-4" />
          </SectionIcon>
          <div>
            <h3 className="font-semibold text-foreground">{summary.name || 'Dataset'}</h3>
            <Badge variant="secondary" className="mt-1 font-mono">
              {summary.nSamples} samples × {summary.nFeatures} {coordinate}s
            </Badge>
          </div>
        </div>
        {targets.length > 1 && (
          <label className="flex min-w-0 flex-1 items-center justify-end gap-2 text-xs text-muted-foreground" data-view-target>
            <span className="shrink-0 font-medium uppercase tracking-wide">Target shown ({targets.length} targets)</span>
            <TargetSelect ds={ds} value={ds.targetName} onChange={(name) => onSelectTarget?.(name)} disabled={!onSelectTarget} />
          </label>
        )}
        <Button variant="outline" size="sm" className="gap-2" onClick={onOpenConfig}>
          <Settings2 className="h-4 w-4" />
          Configure
        </Button>
      </div>

      <p className="mb-3 text-sm text-muted-foreground">
        Exploration only. Preprocessing is fitted on the run training cohort (labelled train rows, or labelled non-predict rows if no train partition exists), then applied to all rows;
        centred PCA uses all raw spectra and the partition filter changes only the displayed points. Pipeline training remains separate.
        {summary.axisUnit === 'index' ? ' Feature index is positional; no physical wavelength unit was supplied.' : ''}
      </p>
      {(targets.length > 1 || missingViewTargets > 0 || ds.missingFeatures) && (
        <p role="status" data-dataset-missing className="mb-3 text-sm text-muted-foreground">
          {targets.length > 1 ? `nirs4all-io assembled ${targets.length} targets; all are kept. The views show “${ds.targetName}” (change it above); the target to model is chosen in the run settings of the Pipeline step. ` : ''}
          {missingViewTargets > 0 ? `${missingViewTargets} of ${ds.nSamples} samples have no value for “${ds.targetName}”: they stay in the dataset and are omitted from target statistics and colours. ` : ''}
          {ds.missingFeatures ? `${ds.missingFeatures.cells} spectral value${ds.missingFeatures.cells === 1 ? ' is' : 's are'} missing (${ds.missingFeatures.rows} sample${ds.missingFeatures.rows === 1 ? '' : 's'}, ${ds.missingFeatures.columns} ${coordinate}${ds.missingFeatures.columns === 1 ? '' : 's'}): they are shown as gaps in the spectra, and the ${ds.missingFeatures.rows} sample${ds.missingFeatures.rows === 1 ? '' : 's'} concerned ${ds.missingFeatures.rows === 1 ? 'is' : 'are'} left out of the computations that need complete values (preprocessing and PCA previews). ` : ''}
          No row is dropped; what a run does with missing values is chosen in its run settings.
        </p>
      )}
      {targets.some((target) => target.issue) && (
        <div role="status" data-target-issues className="mb-3 text-sm text-brand-amber">
          {targets.filter((target) => target.issue).map((target) => (
            <p key={target.name}>Target “{target.name}” cannot be used as it is: {target.issue}. It is kept in the dataset without values; make its cells consistent in the files (empty, NA or NaN for a missing value) to use it. The other targets are unaffected.</p>
          ))}
        </div>
      )}
      {textAmongNumbers.length > 0 && (
        <p role="status" data-target-text-labels className="mb-3 text-sm text-brand-amber">
          nirs4all-io read “{ds.targetName}” as text labels because of {textAmongNumbers.map((label) => `“${label}”`).join(', ')}. If these mark missing values, use an empty cell, NA, NaN, N/A or null in the file so the column is read as numbers.
        </p>
      )}
      {ds.ioWarnings?.map(warning => <p role="status" key={warning} className="mb-3 text-sm text-brand-amber">{warning}</p>)}
      {ds.folds?.length ? <p role="status" className="mb-3 text-sm text-muted-foreground">Cross-validation and fold preview use the {ds.folds.length} folds supplied with the dataset.</p> : null}
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="w-full">
          <TabsTrigger value="spectra" className="gap-1.5">
            <LineChartIcon className="h-4 w-4" />
            Spectra
          </TabsTrigger>
          <TabsTrigger value="pca" className="gap-1.5">
            <ScatterIcon className="h-4 w-4" />
            PCA
          </TabsTrigger>
          <TabsTrigger value="target" className="gap-1.5">
            <BarChart3 className="h-4 w-4" />
            Target
          </TabsTrigger>
          <TabsTrigger value="summary" className="gap-1.5">
            <Activity className="h-4 w-4" />
            Summary
          </TabsTrigger>
        </TabsList>

        {/* ---- Spectra ---- */}
        <TabsContent value="spectra" className="pt-4">
          <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2">
            <label className="flex items-center gap-2">
              <FieldLabel>Partition</FieldLabel>
              <Segmented value={filter} onChange={setFilter} options={partitionOptions} ariaLabel="Partition filter" />
            </label>
            <label className="flex items-center gap-2">
              <FieldLabel>Preprocess</FieldLabel>
              <select
                value={opId}
                onChange={(e) => setOpId(e.target.value)}
                aria-label="Preprocessing preview"
                className="h-7 rounded-full border border-border bg-card px-3 text-xs font-medium text-foreground outline-none focus:border-brand-teal/50"
              >
                {PREVIEW_OPS.map((o) => (
                  <option key={o.id} value={o.id}>{o.label}</option>
                ))}
              </select>
            </label>
            {op.type ? (
              <label className="flex items-center gap-2">
                <FieldLabel>View</FieldLabel>
                <Segmented
                  value={viewMode}
                  onChange={setViewMode}
                  options={[
                    { value: 'original', label: 'Original' },
                    { value: 'processed', label: 'Processed' },
                    { value: 'both', label: 'Both' },
                    { value: 'difference', label: 'Difference' },
                  ]}
                  ariaLabel="View mode"
                />
              </label>
            ) : null}
          </div>

          <div className="mb-3 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-4 rounded-full" style={{ background: PARTITION_COLOR.train }} /> train
            </span>
            {hasTest && (
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-4 rounded-full" style={{ background: PARTITION_COLOR.test }} /> test
              </span>
            )}
            {spectra.means.map((m) => (
              <span key={m.key} className="flex items-center gap-1.5">
                <span className="h-2 w-4 rounded-full" style={{ background: m.color }} /> {m.label}
              </span>
            ))}
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-4 rounded-sm bg-brand-teal/20" /> min–max range
            </span>
          </div>

          <p role="status" className="mb-2 text-sm text-muted-foreground">
            {op.type && !processed ? preview.error ?? `Computing ${op.label} with Methods…` : `${filter === 'all' ? ds.nSamples : ds.partitions.filter((part) => part === filter).length} displayed rows; ${spectra.lines.length} individual spectra drawn. Mean and min–max range use every displayed finite value. Missing values are gaps.`}
          </p>
          {op.type && preview.result?.warnings?.map((warning) => <p key={warning} className="mb-2 text-xs text-muted-foreground">{warning}</p>)}
          {showSpectra && <>
          <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
            <ComposedChart data={spectra.rows} margin={{ top: 8, right: 12, bottom: 18, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis
                dataKey="x"
                type="number"
                domain={['dataMin', 'dataMax']}
                tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                stroke="var(--border)"
                label={{ value: axisLabel, position: 'insideBottom', offset: -8, fontSize: 12, fill: 'var(--muted-foreground)' }}
              />
              <YAxis tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} stroke="var(--border)" width={48} />
              <Tooltip
                contentStyle={{ borderRadius: 12, border: '1px solid var(--border)', fontSize: 12 }}
                formatter={(v: number | number[]) => (Array.isArray(v) ? `${fmt(v[0])} … ${fmt(v[1])}` : fmt(v))}
                labelFormatter={(l) => `${axisLabel}: ${l}`}
              />
              {spectra.bandKey && (
                <Area
                  type="monotone"
                  dataKey={spectra.bandKey}
                  stroke="none"
                  fill="var(--chart-1)"
                  fillOpacity={0.12}
                  isAnimationActive={false}
                  connectNulls
                />
              )}
              {spectra.lines.map((ln) => (
                <Line
                  key={ln.key}
                  type="monotone"
                  dataKey={ln.key}
                  stroke={ln.color}
                  strokeOpacity={0.18}
                  strokeWidth={1}
                  dot={false}
                  isAnimationActive={false}
                />
              ))}
              {spectra.means.map((m) => (
                <Line
                  key={m.key}
                  type="monotone"
                  dataKey={m.key}
                  stroke={m.color}
                  strokeWidth={2.5}
                  strokeDasharray={m.dash ? '5 4' : undefined}
                  dot={false}
                  isAnimationActive={false}
                />
              ))}
            </ComposedChart>
          </ResponsiveContainer>
          <details className="mt-3 text-sm">
            <summary>Spectra values and range by {summary.axisUnit === 'index' ? 'feature index' : coordinate}</summary>
            <div role="region" aria-label="Spectra display values" tabIndex={0} className="max-h-80 overflow-auto">
              <table className="w-full text-left text-xs">
                <caption>{op.label}, {effectiveMode}, {filter} partitions. Values are display summaries of the owner output; missing values are shown as —.</caption>
                <thead><tr><th scope="col">{axisLabel}</th><th scope="col">Minimum</th><th scope="col">Maximum</th>{spectra.means.map((mean) => <th key={mean.key} scope="col">{mean.label}</th>)}</tr></thead>
                <tbody>{spectra.rows.map((row, index) => <tr key={index}>
                  <th scope="row">{String(row.x)}</th><td>{fmt(Array.isArray(row.band) ? row.band[0] : null)}</td><td>{fmt(Array.isArray(row.band) ? row.band[1] : null)}</td>
                  {spectra.means.map((mean) => <td key={mean.key}>{fmt(typeof row[mean.key] === 'number' ? row[mean.key] as number : null)}</td>)}
                </tr>)}</tbody>
              </table>
            </div>
          </details>
          </>}
        </TabsContent>

        {/* ---- PCA ---- */}
        <TabsContent value="pca" className="pt-4">
          <PcaPanel ds={ds} active={tab === 'pca'} isReg={isReg} filter={filter} cv={cv} pipeline={pipeline} />
        </TabsContent>

        {/* ---- Target ---- */}
        <TabsContent value="target" className="pt-4">
          {isReg ? (
            <>
              {summary.yStats && (
                <div className="mb-3 flex flex-wrap gap-2">
                  <Chip label="min" value={fmt(summary.yStats.min)} />
                  <Chip label="mean" value={fmt(summary.yStats.mean)} />
                  <Chip label="max" value={fmt(summary.yStats.max)} />
                  <Chip label="std" value={fmt(summary.yStats.std)} />
                </div>
              )}
              <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
                <BarChart data={targetBins} margin={{ top: 8, right: 12, bottom: 18, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis
                    dataKey="bin"
                    tick={{ fontSize: 10, fill: 'var(--muted-foreground)' }}
                    stroke="var(--border)"
                    interval="preserveStartEnd"
                    label={{ value: summary.targetName, position: 'insideBottom', offset: -8, fontSize: 12, fill: 'var(--muted-foreground)' }}
                  />
                  <YAxis tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} stroke="var(--border)" width={40} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{ borderRadius: 12, border: '1px solid var(--border)', fontSize: 12 }}
                    formatter={(v: number) => [`${v}`, 'count']}
                    labelFormatter={(l) => `≥ ${l}`}
                  />
                  <Bar dataKey="count" fill={CHART.teal} radius={[3, 3, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </>
          ) : (
            <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
              <BarChart data={summary.classes ?? []} margin={{ top: 8, right: 12, bottom: 18, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                  stroke="var(--border)"
                  label={{ value: summary.targetName, position: 'insideBottom', offset: -8, fontSize: 12, fill: 'var(--muted-foreground)' }}
                />
                <YAxis tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} stroke="var(--border)" width={40} allowDecimals={false} />
                <Tooltip
                  contentStyle={{ borderRadius: 12, border: '1px solid var(--border)', fontSize: 12 }}
                  formatter={(v: number) => [`${v}`, 'count']}
                />
                <Bar dataKey="count" radius={[3, 3, 0, 0]} isAnimationActive={false}>
                  {(summary.classes ?? []).map((_, i) => (
                    <Cell key={i} fill={CLASS_PALETTE[i % CLASS_PALETTE.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
          <p className="mt-2 text-sm text-muted-foreground">Distribution of “{summary.targetName}” over all displayed rows. {missingViewTargets} missing targets are excluded from the counts.</p>
          <details className="mt-3 text-sm">
            <summary>Target distribution counts</summary>
            <table className="w-full text-left text-xs">
              <caption>{summary.targetName}: {isReg ? 'equal-width bins (labels show rounded lower bounds; the last bin includes the maximum)' : 'class counts'}.</caption>
              <thead><tr><th scope="col">{isReg ? 'Bin lower bound' : 'Class'}</th><th scope="col">Count</th></tr></thead>
              <tbody>{isReg ? targetBins.map((bin, index) => <tr key={index}><th scope="row">{bin.bin}</th><td>{bin.count}</td></tr>)
                : (summary.classes ?? []).map((item) => <tr key={item.label}><th scope="row">{item.label}</th><td>{item.count}</td></tr>)}</tbody>
            </table>
          </details>
        </TabsContent>

        {/* ---- Summary ---- */}
        <TabsContent value="summary" className="pt-4">
          {identitySummary.error && <p role="status" className="mb-3 text-sm">{identitySummary.error}</p>}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Stat label="Samples" value={summary.nSamples} />
            <Stat label={summary.axisUnit === 'index' ? 'Features (positional)' : `${title}s`} value={summary.nFeatures} />
            <Stat label="Physical samples" value={identitySummary.count ?? (identitySummary.positional ? 'Unknown (positional rows)' : 'Unavailable: invalid identity')} />
            <Stat label="Repetition column" value={ds.repetition ?? 'Not declared'} />
            <Stat label="Missing targets (train/test)" value={missingTargetCount(ds)} />
            <Stat label="Train / Test" value={`${summary.nTrain} / ${summary.nTest}`} />
            <Stat
              label="Axis range"
              value={`${fmt(summary.axisRange[0], 1)} – ${fmt(summary.axisRange[1], 1)} ${summary.axisUnit}`}
            />
            <Stat label="Task" value={summary.taskType} />
            <Stat label="Target" value={summary.targetName} />
            <Stat label="Targets" value={ds.targets ? targets.length : 1} />
            <Stat label="Missing spectral values" value={ds.missingFeatures ? `${ds.missingFeatures.cells} (${ds.missingFeatures.rows} samples, ${ds.missingFeatures.columns} ${coordinate}s)` : 0} />
          </div>
          {targets.length > 0 && (
            <details className="mt-4 text-sm" open={targets.length > 1} data-targets-table>
              <summary>Targets assembled by nirs4all-io ({targets.length})</summary>
              <div role="region" aria-label="Dataset targets" tabIndex={0} className="mt-2 max-h-80 overflow-auto">
                <table className="w-full text-left text-xs">
                  <caption>Every target column of the dataset, in file order, with the values nirs4all-io reports. Missing values are counted, never filled.</caption>
                  <thead><tr><th scope="col">Target</th><th scope="col">Kind</th><th scope="col">Values</th><th scope="col">Missing</th></tr></thead>
                  <tbody>{targets.map((target) => <tr key={target.name} className={target.name === ds.targetName ? 'font-semibold text-foreground' : undefined}>
                    <th scope="row" className="font-mono">{target.name}{target.name === ds.targetName ? ' (shown)' : ''}</th>
                    <td>{target.issue ? 'inconsistent across partitions' : target.kind === 'classification_string' ? 'text labels' : target.kind === 'classification_integer' ? 'integer classes' : 'numeric'}</td>
                    <td>{target.issue ? 'unusable' : targetCoverage(target, ds.nSamples)}</td>
                    <td>{target.missing}</td>
                  </tr>)}</tbody>
                </table>
              </div>
            </details>
          )}
        </TabsContent>
      </Tabs>
    </Card>
  )
}

type ColorBy = 'fold' | 'target' | 'partition' | 'metadata'
type PcaView = '2d' | '3d'

// 3D scatter is a pure-WebGL2 renderer with zero runtime deps; lazy-load it so it
// stays out of the initial bundle and only fetches when the user enters 3D.
const ScatterWebGL3D = lazy(() => import('./scatter3d/ScatterWebGL3D'))

const MUTED_COLOR = 'var(--muted-foreground)'

/** Owner PCA scatter (2D recharts / 3D WebGL), with native DAG-ML fold colours. */
function PcaPanel({
  ds,
  active,
  isReg,
  filter,
  pipeline,
  cv,
}: {
  ds: MaterializedDataset
  active: boolean
  isReg: boolean
  filter: PartitionFilter
  pipeline?: PipelineDSL
  cv?: PipelineDSL['cv']
}) {
  const [px, setPx] = useState(0)
  const [py, setPy] = useState(1)
  const [pz, setPz] = useState(2)
  const [colorBy, setColorBy] = useState<ColorBy>('fold') // default: colour by CV fold
  const [viewMode, setViewMode] = useState<PcaView>('2d') // 2D recharts is the default (keeps it light)
  const cvIdentity = JSON.stringify(cv ?? null)
  const [foldOverride, setFoldOverride] = useState<{ source: string; count: number | null } | null>(null)
  const supplied = ds.folds?.length
  const foldCount = supplied || (foldOverride?.source === cvIdentity ? foldOverride.count : cv?.folds ?? null)
  const previewCv = useMemo<NonNullable<PipelineDSL['cv']> | null>(() => foldCount === null ? null
    : { ...(cv ?? { seed: 0, strategy: 'auto' as const }), folds: foldCount }, [cv, foldCount])
  const metaCols = ds.metadata ?? []
  const [metaCol, setMetaCol] = useState<string>(metaCols[0]?.name ?? '')

  const preview = useDatasetPreview(ds, 'pca', active, null, colorBy === 'fold' ? previewCv : null, pipeline)
  const pca = useMemo(() => {
    const projection = preview.result?.projection
    if (!projection) return null
    return { scores: projection.coordinates, nComp: projection.coordinates[0]?.length ?? 0,
      explained: projection.explained, usedIdx: preview.result?.rows ?? ds.sampleIds.map((_, row) => row) }
  }, [preview.result, ds])

  const yRange = useMemo(() => {
    if (!isReg) return [0, 1] as const
    let lo = Infinity
    let hi = -Infinity
    for (const v of ds.y) {
      if (!Number.isFinite(v)) continue
      if (v < lo) lo = v
      if (v > hi) hi = v
    }
    return [lo, hi] as const
  }, [ds, isReg])

  // Row → owner CV fold index, using the exact run cohort and configuration.
  const foldOf = useMemo(() => {
    const m = new Map<number, number>()
    // fold rows are output rows of the preview; `rows` maps them back to dataset rows
    const datasetRow = (output: number) => preview.result?.rows?.[output] ?? output
    preview.result?.folds?.folds.forEach((fold, index) => fold.test.forEach((row) => m.set(datasetRow(row), index)))
    return m
  }, [preview.result])

  const metaColumn = metaCols.find((c) => c.name === metaCol)
  const metaInfo = useMemo(() => {
    if (!metaColumn) return null
    if (metaColumn.kind === 'numeric') {
      let lo = Infinity
      let hi = -Infinity
      for (const v of metaColumn.values) {
        if (typeof v === 'number' && Number.isFinite(v)) {
          if (v < lo) lo = v
          if (v > hi) hi = v
        }
      }
      return { numeric: true as const, lo, hi }
    }
    const vocab = Array.from(new Set(metaColumn.values.filter((v): v is string => v != null))).sort()
    return { numeric: false as const, vocab }
  }, [metaColumn])

  if (!pca || pca.nComp < 1) {
    return <div role="status" className="py-12 text-center text-sm text-muted-foreground">
      {preview.error ?? (preview.result ? 'Methods returned no PCA coordinates; see owner notices below.' : 'Computing principal components with Methods…')}
      {preview.result?.warnings?.map((warning) => <p key={warning}>{warning}</p>)}
    </div>
  }
  if (pca.nComp < 2) {
    return <p className="py-12 text-center text-sm text-muted-foreground">Not enough samples/features for a 2-D PCA.</p>
  }

  const a = Math.min(px, pca.nComp - 1)
  const b = Math.min(py, pca.nComp - 1)
  const c = Math.min(pz, pca.nComp - 1)
  const has3d = pca.nComp >= 3
  const is3d = viewMode === '3d' && has3d

  const colorOf = (row: number): string => {
    switch (colorBy) {
      case 'partition':
        return PARTITION_COLOR[ds.partitions[row]] ?? PARTITION_COLOR.train
      case 'fold': {
        const f = foldOf.get(row)
        return f === undefined ? MUTED_COLOR : CLASS_PALETTE[f % CLASS_PALETTE.length]
      }
      case 'metadata': {
        if (!metaColumn || !metaInfo) return MUTED_COLOR
        const v = metaColumn.values[row]
        if (v == null) return MUTED_COLOR
        if (metaInfo.numeric) {
          const t = metaInfo.hi > metaInfo.lo ? (Number(v) - metaInfo.lo) / (metaInfo.hi - metaInfo.lo) : 0.5
          return continuousColor(t)
        }
        const idx = metaInfo.vocab.indexOf(String(v))
        return idx >= 0 ? CLASS_PALETTE[idx % CLASS_PALETTE.length] : MUTED_COLOR
      }
      default: // target
        if (!hasTarget(ds, row)) return MUTED_COLOR
        if (isReg) {
          const [lo, hi] = yRange
          const t = hi > lo ? (ds.y[row] - lo) / (hi - lo) : 0.5
          return continuousColor(t)
        }
        return CLASS_PALETTE[Math.round(ds.y[row]) % CLASS_PALETTE.length]
    }
  }
  const pts = pca.scores.map((s, i) => {
    const row = pca.usedIdx[i]
    return { x: s[a], y: s[b], z: has3d ? s[c] : 0, color: colorOf(row), row, scores: s }
  })
  const filtered = filter === 'all' ? pts : pts.filter((p) => ds.partitions[p.row] === filter)

  const pcOptions = Array.from({ length: pca.nComp }, (_, i) => ({ value: String(i), label: `PC${i + 1}` }))
  const ev = (i: number) => !pca.explained ? 'variance unavailable' : Number.isFinite(pca.explained[i]) ? `${(pca.explained[i] * 100).toFixed(1)}%` : 'unresolved'
  const explained = pca.explained?.slice(0, pca.nComp)
  const cumulative = explained && explained.length === pca.nComp && explained.every(Number.isFinite)
    ? explained.reduce((sum, value) => sum + value, 0) : null

  const colorOptions: { value: ColorBy; label: string }[] = [
    { value: 'fold', label: 'Fold' },
    { value: 'target', label: isReg ? 'Y value' : 'Class' },
    { value: 'partition', label: 'Partition' },
    ...(metaCols.length ? [{ value: 'metadata' as const, label: 'Metadata' }] : []),
  ]

  const selectCls =
    'h-7 rounded-full border border-border bg-card px-3 text-xs font-medium text-foreground outline-none focus:border-brand-teal/50'

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2">
        {has3d && (
          <label className="flex items-center gap-2">
            <FieldLabel>View</FieldLabel>
            <Segmented
              value={viewMode}
              onChange={setViewMode}
              options={[{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }]}
              ariaLabel="View mode"
            />
          </label>
        )}
        <label className="flex items-center gap-2">
          <FieldLabel>X</FieldLabel>
          <Segmented value={String(a)} onChange={(v) => setPx(Number(v))} options={pcOptions} ariaLabel="X component" />
        </label>
        <label className="flex items-center gap-2">
          <FieldLabel>Y</FieldLabel>
          <Segmented value={String(b)} onChange={(v) => setPy(Number(v))} options={pcOptions} ariaLabel="Y component" />
        </label>
        {is3d && (
          <label className="flex items-center gap-2">
            <FieldLabel>Z</FieldLabel>
            <Segmented value={String(c)} onChange={(v) => setPz(Number(v))} options={pcOptions} ariaLabel="Z component" />
          </label>
        )}
        <label className="flex items-center gap-2">
          <FieldLabel>Colour</FieldLabel>
          <Segmented value={colorBy} onChange={setColorBy} options={colorOptions} ariaLabel="Colour by" />
        </label>
        {colorBy === 'fold' && (
          <label className="flex items-center gap-2">
            <FieldLabel>Folds</FieldLabel>
            <select disabled={!!supplied} value={foldCount === null ? '' : String(foldCount)} onChange={(e) => setFoldOverride({ source: cvIdentity, count: e.target.value === '' ? null : Number(e.target.value) })} aria-label="Fold count" className={selectCls}>
              <option value="">{cv ? 'No fold preview' : 'No configured CV'}</option>
              {[...new Set(supplied ? [supplied] : [...(cv ? [cv.folds] : []), 3, 5, 10])].sort((a, b) => a - b).map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
          </label>
        )}
        {colorBy === 'metadata' && metaCols.length > 0 && (
          <label className="flex items-center gap-2">
            <FieldLabel>Column</FieldLabel>
            <select value={metaCol} onChange={(e) => setMetaCol(e.target.value)} aria-label="Metadata column" className={selectCls}>
              {metaCols.map((cc) => <option key={cc.name} value={cc.name}>{cc.name}</option>)}
            </select>
          </label>
        )}
      </div>

      {is3d ? (
        <Suspense fallback={<div className="flex items-center justify-center text-sm text-muted-foreground" style={{ height: CHART_HEIGHT }}>Loading 3D view…</div>}>
          <ScatterWebGL3D
            points={filtered.map((p) => [p.x, p.y, p.z] as [number, number, number])}
            colors={filtered.map((p) => p.color)}
            axisLabels={[`PC${a + 1}`, `PC${b + 1}`, `PC${c + 1}`]}
            height={CHART_HEIGHT}
          />
        </Suspense>
      ) : (
        <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
          <RScatterChart margin={{ top: 8, right: 16, bottom: 18, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis
              type="number"
              dataKey="x"
              tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
              stroke="var(--border)"
              label={{ value: `PC${a + 1} (${ev(a)})`, position: 'insideBottom', offset: -8, fontSize: 12, fill: 'var(--muted-foreground)' }}
            />
            <YAxis
              type="number"
              dataKey="y"
              tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
              stroke="var(--border)"
              width={48}
              label={{ value: `PC${b + 1} (${ev(b)})`, angle: -90, position: 'insideLeft', fontSize: 12, fill: 'var(--muted-foreground)' }}
            />
            <Tooltip
              cursor={{ strokeDasharray: '3 3' }}
              contentStyle={{ borderRadius: 12, border: '1px solid var(--border)', fontSize: 12 }}
              formatter={(v: number) => fmt(v)}
            />
            <Scatter data={filtered} isAnimationActive={false}>
              {filtered.map((p, i) => (
                <Cell key={i} fill={p.color} fillOpacity={0.78} />
              ))}
            </Scatter>
          </RScatterChart>
        </ResponsiveContainer>
      )}

      <p className="mt-2 text-xs text-muted-foreground">
        Methods PCA: {filtered.length} displayed rows; top {pca.nComp} PCs explain <span className="font-mono text-foreground">{cumulative === null ? (pca.explained ? 'an unresolved fraction' : 'an unavailable fraction') : `${(cumulative * 100).toFixed(1)}%`}</span> of variance
        {pca.usedIdx.length < ds.nSamples ? ` · computed on a ${pca.usedIdx.length}-sample subset` : ''}.
        {colorBy === 'fold' ? ' Colour: DAG-ML preview CV fold; rows outside the owner CV cohort are muted and labelled not in CV.' : ''}
        {colorBy === 'target' && isReg ? ' Colour: teal (low) → amber (high) Y.' : ''}
        {is3d ? ' Drag or use arrow keys to rotate; scroll or use plus/minus to zoom; Home resets the camera.' : ''}
      </p>
      <p className="mt-2 text-xs text-muted-foreground">Explained variance: {pcOptions.map((pc, index) => `${pc.label}: ${ev(index)}`).join(' · ')}.</p>
      {colorBy === 'fold' && <p className="mt-2 text-xs text-muted-foreground" data-preview-cv-context>
        {!supplied && !cv ? 'No CV is configured in the pipeline. Selecting a fold count creates a separate exploration preview. ' : ''}
        {supplied ? 'Using the supplied folds. ' : previewCv ? `${previewCv.folds} folds; seed ${previewCv.seed}; strategy ${previewCv.strategy ?? 'auto'}. ` : 'No fold assignment requested. '}
        {!supplied && cv && previewCv?.folds !== cv.folds ? 'The preview fold count differs from the pipeline. ' : ''}
        Preview matches a run only with the same CV configuration and training cohort/partitions.
        {' '}With an explicit train partition, test, predict and missing-target rows are not in CV; a run never fits on held-out test rows, so a dataset without a train partition runs only through a split step.
      </p>}
      {preview.result?.warnings?.map((warning) => <p key={warning} className="mt-2 text-xs text-muted-foreground">{warning}</p>)}
      <details className="mt-3 text-sm">
        <summary>PCA coordinates and fold assignments</summary>
        <div role="region" aria-label="Owner PCA values" tabIndex={0} className="max-h-80 overflow-auto">
          <table className="w-full text-left text-xs">
            <caption>Methods PCA, raw spectra, {filter} partitions. Row numbers preserve repeated sample IDs. {colorBy === 'fold' && supplied ? 'Fold assignments come from the dataset.' : colorBy === 'fold' && previewCv ? `Fold assignments use native preview CV: ${previewCv.folds} folds, seed ${previewCv.seed}, strategy ${previewCv.strategy ?? 'auto'}; rows outside the cohort are not in CV.` : 'Fold preview was not requested.'}</caption>
            <thead><tr><th scope="col">Row</th><th scope="col">Sample ID</th><th scope="col">Partition</th><th scope="col">Preview fold</th><th scope="col">Target</th><th scope="col">{metaCol || 'Metadata'}</th>
              {pcOptions.map((pc) => <th key={pc.value} scope="col">{pc.label}</th>)}</tr></thead>
            <tbody>{filtered.map((point) => {
              return <tr key={point.row}><th scope="row">{point.row + 1}</th><td>{ds.sampleIds[point.row]}</td><td>{ds.partitions[point.row]}</td>
                <td>{foldOf.has(point.row) ? preview.result?.folds?.folds[foldOf.get(point.row)!].label : 'not in CV'}</td><td>{!hasTarget(ds, point.row) ? '—' : isReg ? fmt(ds.y[point.row]) : ds.classes?.[point.row] ?? '—'}</td><td>{String(metaColumn?.values[point.row] ?? '—')}</td>
                {pcOptions.map((pc) => <td key={pc.value}>{fmt(point.scores[Number(pc.value)])}</td>)}
              </tr>
            })}</tbody>
          </table>
        </div>
      </details>
    </div>
  )
}
