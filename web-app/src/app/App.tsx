import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Cpu,
  Database,
  GitBranch,
  LineChart,
  Loader2,
  Lock,
  Microscope,
  Moon,
  Play,
  Sparkles,
  Sun,
  Upload,
} from 'lucide-react'
import { BrandMark } from '@/app/components/BrandMark'
import { DatasetConfigDialog } from '@/components/dataset/DatasetConfigDialog'
import { DatasetUpload } from '@/components/dataset/DatasetUpload'
import { DatasetView } from '@/components/dataset/DatasetView'
import { inheritPlaygroundDatasetKey, playgroundDatasetKey } from '@/components/dataset/playgroundAdapter'
import { PlaygroundPanel } from '@/components/dataset/PlaygroundPanel'
import { ExecutionLog, PipelineBuilder } from '@/components/pipeline'
import { RunSettings } from '@/components/pipeline/RunSettings'
import { migrateLegacyBranch } from '@/components/pipeline/_helpers'
import { PredictionPanel } from '@/components/results/PredictionPanel'
import { ExplainPanel } from '@/components/explain/ExplainPanel'
import { ModelPicker, type ModelChoice } from '@/components/results/ModelPicker'
import { explainAxisFor, modelTargetNames } from '@/components/explain/explainView'
import { enabledSteps, type StepId } from '@/app/steps'
import { ResultsList } from '@/components/results/ResultsList'
import { ResultsVisualization } from '@/components/results/ResultsVisualization'
import { ResultsNotices } from '@/components/results/ResultsNotices'
import { defaultEvaluationScore } from '@/components/results/inspectorAdapter'
import { ResultsWorkbench } from '@/components/results/ResultsWorkbench'
import { defaultPipeline } from '@/catalog/build'
import { engine } from '@/engine/client'
import { rtResultEnvelopeToDisplayRunResult, type RtResultWire } from '@/engine/rt-result'
import { type ArrayDataset, type DatasetSummary, materializeArrays, summarize } from '@/data/dataset'
import { keptMissingSpectraNotice, prepareRunDataset, renameTarget, selectDatasetTarget, setTargetTask } from '@/data/targets'
import { loadSampleDataset, SAMPLES, type SampleId } from '@/data/samples'
import { type LoadedModel, parseN4aFile } from '@/lib/n4a'
import { applyTheme, clearServerSessionModel, hasEarlierSession, loadSession, loadTheme, saveSession, type Theme } from '@/lib/persist'
import { ServerWorkspacePanel } from '@/components/server/ServerWorkspacePanel'
import type { RestoredWebWorkspace } from '@/lib/serverWorkspace'
import { Progress } from '@/app/components/ui/progress'
import { cn } from '@/app/components/ui/utils'
import { formatRuntimeErrorForUi } from '@/app/runtimeErrors'
import { RuntimeEngineBadge } from 'nirs4all-ui/components'
import { ioRetainedOf, replaceMissingSpectra, type Analysis } from '@/data/wasm-io'
import type { DatasetConfigPatch, PredictedRows } from '@/components/contracts'
import type { DagMlLineage } from '@/engine/dagml'
import type { MaterializedDataset, MissingSpectraChoice, MissingValuePolicy, PipelineDSL, Partition, RunLogEntry, RunProgress, RunResult, ScoreNode, TaskType } from '@/engine/types'

type DatasetSourceKind = 'upload' | 'sample' | 'server'

declare global {
  interface Window {
    __n4aE2E?: {
      getSessionIdentity: () => { datasetKey: string | null; runCalls: number; datasetLoads: number; lastRunId: string | null }
      importRtResult: (wire: RtResultWire) => { runId: string; selectedScoreId: string | null; scoreCount: number }
      runDatasetPipeline: (payload: { dataset: ArrayDataset; pipeline: PipelineDSL }) => Promise<{ runId: string; selectedScoreId: string | null; scoreCount: number; engine: string; refitRows: number; cvRows: number }>
    }
    __n4aLastRun?: RunResult
  }
}

interface DatasetSessionInfo {
  name: string
  kind: DatasetSourceKind
  loadedAt: number
}

const STEPS: { id: StepId; label: string; hint: string; icon: typeof Upload }[] = [
  { id: 'dataset', label: 'Dataset', hint: 'Upload spectra', icon: Upload },
  { id: 'explore', label: 'Explore', hint: 'Inspect & configure', icon: Database },
  { id: 'pipeline', label: 'Pipeline', hint: 'Build & run', icon: GitBranch },
  { id: 'results', label: 'Results', hint: 'Scores & residuals', icon: LineChart },
  { id: 'predict', label: 'Predict', hint: 'New spectra', icon: Sparkles },
  { id: 'explain', label: 'Explain', hint: 'Why this prediction', icon: Microscope },
]

export default function App() {
  const [dataset, setDataset] = useState<MaterializedDataset | null>(null)
  const [summary, setSummary] = useState<DatasetSummary | null>(null)
  const [datasetInfo, setDatasetInfo] = useState<DatasetSessionInfo | null>(null)
  // session restore: the user's edited pipeline + an imported model survive reload.
  // A restored legacy `branch` block is migrated to the `containers` tree model.
  const [pipeline, setPipeline] = useState<PipelineDSL>(() => {
    const restored = loadSession().pipeline
    return restored ? migrateLegacyBranch(restored) : defaultPipeline('regression')
  })
  const [sampleId, setSampleId] = useState<SampleId | null>(null)
  // Launch choices of the next run (the target is the dataset's projected target, shown and changeable
  // in the run settings): what it does with samples without a target value, and — asked only when the
  // spectra hold missing values, with no default — what it does with those. Never applied to the dataset.
  const [missingValues, setMissingValues] = useState<MissingValuePolicy>('exclude_samples')
  const [missingSpectra, setMissingSpectra] = useState<MissingSpectraChoice | null>(null)
  // The exact view of the data each run executed on (its target, its left-out rows/columns).
  const runDatasets = useRef(new WeakMap<RunResult, MaterializedDataset>())
  // The pipeline edited for the other task family (regression / classification) of this dataset's
  // targets: switching between a numeric and a class target swaps pipelines instead of losing one.
  const pipelineByFamily = useRef<Partial<Record<'regression' | 'classification', PipelineDSL>>>({})
  const [runs, setRuns] = useState<RunResult[]>([])
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null)
  const [selectedScore, setSelectedScore] = useState<ScoreNode | null>(null)
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState<RunProgress | null>(null)
  const [runLog, setRunLog] = useState<RunLogEntry[]>([])
  const [configOpen, setConfigOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [earlier, setEarlier] = useState(hasEarlierSession)
  const [error, setError] = useState<string | null>(null)
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [importedModel, setImportedModel] = useState<{ model: LoadedModel | null; origin: 'local' | 'server'; archive: Blob | null }>(() => ({ model: loadSession().model ?? null, origin: 'local', archive: null }))
  const loadedModel = importedModel.model
  const loadedModelArchive = loadedModel && importedModel.archive ? { model: loadedModel, archive: importedModel.archive } : null
  const [step, setStep] = useState<StepId>('dataset')
  // the last Predict input; Explain uses it only while its model is the active one
  const [predictedRows, setPredictedRows] = useState<PredictedRows | null>(null)
  const [workbench, setWorkbench] = useState<'playground' | 'inspector' | null>(null)
  const [openedWorkbenches, setOpenedWorkbenches] = useState({ playground: false, inspector: false })
  const workbenchHeading = useRef<HTMLHeadingElement | null>(null)
  const workbenchOpener = useRef<HTMLElement | null>(null)
  const [theme, setTheme] = useState<Theme>(() => loadTheme())
  const abortRef = useRef<AbortController | null>(null)
  const runTokenRef = useRef(0)
  // Read-only E2E counters distinguish navigation from execution or dataset adoption.
  const sessionActivity = useRef({ runCalls: 0, datasetLoads: 0 })
  const liveDataset = useRef(dataset)
  liveDataset.current = dataset
  const livePipeline = useRef(pipeline)
  livePipeline.current = pipeline

  // apply the persisted light/dark choice to <html> (and on every toggle)
  useEffect(() => {
    applyTheme(theme)
  }, [theme])

  const adoptDataset = useCallback((ds: MaterializedDataset, opts?: { keepPipeline?: boolean; sourceName?: string; sourceKind?: DatasetSourceKind }) => {
    abortRef.current?.abort()
    abortRef.current = null
    runTokenRef.current++
    setWorkbench(null)
    setOpenedWorkbenches({ playground: false, inspector: false })
    setConfigOpen(false)
    sessionActivity.current.datasetLoads++
    setMissingValues('exclude_samples')
    setMissingSpectra(null)
    pipelineByFamily.current = {}
    setDataset(ds)
    setSummary(summarize(ds))
    setDatasetInfo({
      name: opts?.sourceName ?? ds.targetName ?? 'Dataset',
      kind: opts?.sourceKind ?? 'upload',
      loadedAt: Date.now(),
    })
    if (!opts?.keepPipeline) setPipeline(defaultPipeline(ds.taskType, ds)) // keep a restored pipeline on session reload
    setRuns([])
    setSelectedRunId(null)
    setSelectedScore(null)
    setRunning(false)
    setProgress(null)
    setRunLog([])
    setError(null)
    setStep('explore') // land on Explore so the user reviews the loaded dataset
  }, [])

  const onDataset = useCallback(
    (ds: MaterializedDataset, name: string, a?: Analysis) => {
      adoptDataset(ds, { sourceName: name, sourceKind: 'upload' })
      setSampleId(null) // an uploaded dataset isn't a restorable bundled sample
      setAnalysis(a ?? null)
    },
    [adoptDataset],
  )

  const onLoadSample = useCallback(
    async (sample?: SampleId) => {
      setBusy(true)
      setError(null)
      try {
        const sid = sample ?? 'corn'
        const sampleName = SAMPLES.find((s) => s.id === sid)?.name ?? sid
        adoptDataset(await loadSampleDataset(sample), { sourceName: sampleName, sourceKind: 'sample' })
        setSampleId(sid) // remember which bundled sample, for session restore
        setAnalysis(null)
      } catch (e) {
        setError(formatRuntimeErrorForUi(e))
      } finally {
        setBusy(false)
      }
    },
    [adoptDataset],
  )

  // Restore a previous session's bundled sample (once, on mount), keeping the
  // restored pipeline rather than resetting it to the task default.
  const didRestore = useRef(false)
  useEffect(() => {
    if (didRestore.current) return
    didRestore.current = true
    const sid = loadSession().sampleId
    if (!sid) return
    setBusy(true)
    const restoreToken = runTokenRef.current
    loadSampleDataset(sid)
      .then((ds) => {
        if (restoreToken !== runTokenRef.current) return
        adoptDataset(ds, { keepPipeline: true, sourceName: SAMPLES.find((s) => s.id === sid)?.name ?? sid, sourceKind: 'sample' })
        setSampleId(sid)
        setStep('pipeline') // land on the editor where the restored pipeline lives
      })
      .catch(() => {/* sample unavailable — start fresh */})
      .finally(() => setBusy(false))
  }, [adoptDataset])

  // Persist the session (pipeline + imported model + active bundled sample).
  useEffect(() => {
    saveSession({ pipeline, model: loadedModel, modelOrigin: importedModel.origin, sampleId })
  }, [pipeline, loadedModel, importedModel.origin, sampleId])

  const onImportModel = useCallback(async (file: File) => {
    setWorkbench(null)
    setError(null)
    try {
      const loaded = await parseN4aFile(file)
      setImportedModel({ model: loaded, origin: 'local', archive: file })
      setStep('predict') // a saved model goes straight to scoring new spectra
    } catch (e) {
      setError(formatRuntimeErrorForUi(e))
      setStep('dataset')
    }
  }, [])

  const onRestoreWorkspace = useCallback((restored: RestoredWebWorkspace) => {
    abortRef.current?.abort()
    abortRef.current = null
    runTokenRef.current++
    setWorkbench(null)
    setOpenedWorkbenches({ playground: false, inspector: false })
    setRuns([])
    setSelectedRunId(null)
    setSelectedScore(null)
    setRunning(false)
    setProgress(null)
    setRunLog([])
    setError(null)
    setAnalysis(restored.dataset ? ioRetainedOf(restored.dataset)?.analysis ?? null : null)
    setSampleId(null)
    setConfigOpen(false)
    if (restored.dataset) {
      adoptDataset(restored.dataset, { keepPipeline: true, sourceName: restored.datasetName, sourceKind: 'server' })
    } else {
      setDataset(null)
      setSummary(null)
      setDatasetInfo(null)
    }
    setPipeline(restored.pipeline)
    setImportedModel({ model: restored.loadedModel, origin: 'server', archive: restored.modelArchive })
    setTheme(restored.editor.theme)
    const desired = restored.editor.step
    setStep(!restored.dataset ? (restored.loadedModel ? 'predict' : 'dataset')
      : desired === 'results' || desired === 'predict' && !restored.loadedModel ? 'pipeline' : desired)
  }, [adoptDataset])

  // Change the projected target (Explore, the run settings): the other targets, the rows and the
  // runs already computed stay as they are. Between a numeric and a class target the pipeline of
  // the other task family is put aside and brought back, never discarded.
  const onSelectTarget = useCallback((name: string) => {
    const prev = liveDataset.current
    if (!prev || prev.targetName === name) return
    try {
      const next = inheritPlaygroundDatasetKey(prev, selectDatasetTarget(prev, name))
      setDataset(next)
      setSummary(summarize(next))
      const family = (task: TaskType) => (task === 'regression' ? 'regression' : 'classification')
      if (family(next.taskType) !== family(prev.taskType)) {
        pipelineByFamily.current[family(prev.taskType)] = livePipeline.current
        setPipeline(pipelineByFamily.current[family(next.taskType)] ?? defaultPipeline(next.taskType, next))
      }
      setError(null)
    } catch (e) {
      setError(formatRuntimeErrorForUi(e))
    }
  }, [])

  const applyConfigPatch = useCallback(
    (patch: DatasetConfigPatch) => {
      setWorkbench(null)
      // a target/task/partition change invalidates any prior run — abort, drop
      // stale results & their fitted models, and send the user back to the pipeline
      if (patch.target !== undefined || patch.taskType !== undefined || patch.testFraction != null || patch.repetition !== undefined) {
        abortRef.current?.abort()
        abortRef.current = null
        runTokenRef.current++
        setRuns([])
        setSelectedRunId(null)
        setSelectedScore(null)
        setRunning(false)
        setProgress(null)
        setRunLog([])
        setStep((s) => (s === 'results' || s === 'predict' || s === 'explain' ? 'pipeline' : s))
      }
      setDataset((prev) => {
        if (!prev) return prev
        // the chosen target first, then its display name and task type
        let next: MaterializedDataset = patch.target && patch.target !== prev.targetName ? selectDatasetTarget(prev, patch.target) : { ...prev }
        if (patch.targetName) next = renameTarget(next, patch.targetName)
        if (patch.taskType && patch.taskType !== next.taskType) {
          next = setTargetTask(next, patch.taskType)
        }
        if (next.taskType !== prev.taskType) setPipeline(defaultPipeline(next.taskType, next))
        if (patch.testFraction != null && !prev.partitions.includes('test')) {
          const cut = Math.floor(prev.nSamples * (1 - patch.testFraction))
          next.partitions = prev.partitions.map((_, i) => (i < cut ? 'train' : 'test') as Partition)
        }
        if (patch.repetition === null) delete next.repetition
        else if (patch.repetition !== undefined) next.repetition = patch.repetition
        setSummary(summarize(next))
        return next
      })
    },
    [],
  )

  const onRun = useCallback(async () => {
    if (!dataset) return
    if (!pipeline.model) {
      setError('Add a model to run / score — this pipeline is preprocessing-only.')
      return
    }
    // The run's own view of the data: the launch target, and — when values are missing — what the
    // user chose for them (replacement values come from nirs4all-io). A missing choice or a `refuse`
    // strategy stops here, before anything runs.
    let prepared: ReturnType<typeof prepareRunDataset>
    try {
      const selection = { target: dataset.targetName, missingValues, missingSpectra }
      prepareRunDataset(dataset, { ...selection, missingSpectra: missingSpectra?.action === 'replace' ? { action: 'keep' } : missingSpectra }) // choices are checked before io is asked
      const replaced = dataset.missingFeatures && missingSpectra?.action === 'replace' ? await replaceMissingSpectra(dataset, missingSpectra) : undefined
      prepared = prepareRunDataset(dataset, selection, replaced)
    } catch (e) {
      setError(formatRuntimeErrorForUi(e))
      setStep('pipeline')
      return
    }
    abortRef.current?.abort()
    setRunning(true)
    setError(null)
    setStep('pipeline')
    const firstProgress: RunProgress = { phase: 'preprocess', pct: 0, message: 'starting analysis' }
    setProgress(firstProgress)
    setRunLog([{ ts: Date.now(), phase: firstProgress.phase, pct: firstProgress.pct, message: firstProgress.message }])
    const ctrl = new AbortController()
    abortRef.current = ctrl
    const token = ++runTokenRef.current
    const handleProgress = (p: RunProgress) => {
      setProgress(p)
      setRunLog((prev) => {
        const entry: RunLogEntry = { ts: Date.now(), phase: p.phase, pct: Math.round(p.pct), message: p.message }
        // bounded for huge sweeps; entry 0 is kept — it anchors the relative timestamps
        if (prev.length >= 500) return [prev[0], ...prev.slice(prev.length - 498), entry]
        return [...prev, entry]
      })
    }
    try {
      sessionActivity.current.runCalls++
      const result = await engine.run(prepared.dataset, pipeline, { signal: ctrl.signal, onProgress: handleProgress })
      if (token !== runTokenRef.current) return
      result.dataSelection = prepared.effect
      runDatasets.current.set(result, prepared.dataset)
      // Test-only introspection hook (read by tests/generators-smoke.mjs to prove
      // OOF is assembled once per variant, not duplicated ×variantCount).
      ;(window as unknown as { __n4aLastRun?: RunResult }).__n4aLastRun = result
      setRuns((r) => [result, ...r])
      setSelectedRunId(result.id)
      setSelectedScore(defaultEvaluationScore(result))
      setStep('results')
    } catch (e) {
      if (token === runTokenRef.current && !(e instanceof DOMException && e.name === 'AbortError')) {
        // a refusal after “leave as is” is explained in the user's terms, followed by the owner's own message
        setError([keptMissingSpectraNotice(prepared.effect), formatRuntimeErrorForUi(e)].filter(Boolean).join('\n'))
      }
    } finally {
      // only the latest run owns the run-scoped UI state
      if (token === runTokenRef.current) {
        setRunning(false)
        setProgress(null)
      }
      if (abortRef.current === ctrl) abortRef.current = null
    }
  }, [dataset, pipeline, missingValues, missingSpectra])

  const onCancel = useCallback(() => abortRef.current?.abort(), [])

  const onSelect = useCallback((run: RunResult, score: ScoreNode) => {
    setSelectedRunId(run.id)
    setSelectedScore(score)
  }, [])

  const onSelectRun = useCallback((run: RunResult) => {
    setSelectedRunId(run.id)
    setSelectedScore(null)
  }, [])
  const onClearSelection = useCallback(() => setSelectedScore(null), [])
  // Predict/Explain model choice: a run's refit model or the imported .n4a model. Rows scored by
  // the previous model are dropped so Explain never presents them as this model's predictions.
  const onPickModel = useCallback((choice: ModelChoice) => {
    setSelectedRunId(choice.kind === 'run' ? choice.runId : null)
    setSelectedScore(null)
    setPredictedRows(null)
  }, [])

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('n4a_e2e') !== '1') return
    window.__n4aE2E = {
      getSessionIdentity: () => ({
        datasetKey: liveDataset.current ? playgroundDatasetKey(liveDataset.current) : null,
        ...sessionActivity.current,
        lastRunId: window.__n4aLastRun?.id ?? null,
      }),
      importRtResult: (wire: RtResultWire) => {
        const run = rtResultEnvelopeToDisplayRunResult(wire)
        const score = defaultEvaluationScore(run)
        setWorkbench(null)
        setRuns([run])
        setSelectedRunId(run.id)
        setSelectedScore(score)
        setStep('results')
        setError(null)
        return { runId: run.id, selectedScoreId: score?.id ?? null, scoreCount: 1 + (run.cv ? 1 : 0) + run.folds.length }
      },
      runDatasetPipeline: async ({ dataset: payload, pipeline: rawPipeline }) => {
        const ds = await materializeArrays(payload)
        const dsl = migrateLegacyBranch(rawPipeline)
        abortRef.current?.abort()
        abortRef.current = null
        runTokenRef.current++
        adoptDataset(ds, { keepPipeline: true, sourceName: 'E2E oracle dataset', sourceKind: 'upload' })
        setPipeline(dsl)
        setStep('pipeline')
        setRunning(true)
        setError(null)
        const firstProgress: RunProgress = { phase: 'preprocess', pct: 0, message: 'starting E2E analysis' }
        setProgress(firstProgress)
        setRunLog([{ ts: Date.now(), phase: firstProgress.phase, pct: firstProgress.pct, message: firstProgress.message }])
        const ctrl = new AbortController()
        abortRef.current = ctrl
        const token = ++runTokenRef.current
        try {
          sessionActivity.current.runCalls++
          const result = await engine.run(ds, dsl, {
            signal: ctrl.signal,
            onProgress: (p) => {
              setProgress(p)
              setRunLog((prev) => [...prev.slice(-499), { ts: Date.now(), phase: p.phase, pct: Math.round(p.pct), message: p.message }])
            },
          })
          if (token !== runTokenRef.current) throw new DOMException('Run superseded', 'AbortError')
          window.__n4aLastRun = result
          const score = defaultEvaluationScore(result)
          setRuns([result])
          setSelectedRunId(result.id)
          setSelectedScore(score)
          setStep('results')
          return {
            runId: result.id,
            selectedScoreId: score?.id ?? null,
            scoreCount: 1 + (result.cv ? 1 : 0) + result.folds.length,
            engine: result.engine,
            refitRows: result.refit.predictions.length,
            cvRows: result.cv?.predictions.length ?? 0,
          }
        } finally {
          if (token === runTokenRef.current) {
            setRunning(false)
            setProgress(null)
          }
          if (abortRef.current === ctrl) abortRef.current = null
        }
      },
    }
    window.dispatchEvent(new Event('n4a:e2e-ready'))
    return () => {
      delete window.__n4aE2E
    }
  }, [adoptDataset])

  const selectedRun = runs.find((r) => r.id === selectedRunId) ?? null

  const enabled = useMemo<Record<StepId, boolean>>(
    () => enabledSteps({ hasDataset: !!dataset, runCount: runs.length, hasSelectedRun: !!selectedRun, hasLoadedModel: !!loadedModel }),
    [dataset, runs.length, selectedRun, loadedModel],
  )

  const go = (id: StepId) => {
    if (enabled[id]) setStep(id)
  }

  const openWorkbench = (view: 'playground' | 'inspector') => {
    workbenchOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setOpenedWorkbenches((opened) => ({ ...opened, [view]: true }))
    setWorkbench(view)
  }
  const closeWorkbench = () => {
    setWorkbench(null)
    requestAnimationFrame(() => workbenchOpener.current?.focus())
  }
  useEffect(() => {
    if (workbench) workbenchHeading.current?.focus()
  }, [workbench])

  const lineage = selectedRun?.lineage as DagMlLineage | undefined
  const dataServed = lineage?.dataProvider?.status === 'materialized' ? lineage.dataProvider : null
  const dataFallback = lineage?.dataProvider && lineage.dataProvider.status !== 'materialized' ? lineage.dataProvider : null
  // B-018: the dag-ml scheduler degraded to the libn4m fold chain — surface it (the
  // run still produced valid scores, but it is not a clean native execution).
  const schedulerFallback = lineage?.schedulerFallback ? selectedRun?.diagnostics?.[0] ?? true : null

  return (
    <div data-workbench={workbench ?? undefined} className={cn('flex flex-col n4a-app-bg', workbench ? 'h-screen overflow-hidden' : 'min-h-screen')}>
      <div className="h-1.5 shrink-0 n4a-spectrum-strip" />

      {/* ── top runtime bar ───────────────────────────────────────────── */}
      <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-3 border-b border-border/70 bg-card/80 px-4 backdrop-blur supports-[backdrop-filter]:bg-card/65">
        <div className="flex items-center gap-2.5">
          <BrandMark className="size-8 shrink-0 rounded-[9px] shadow-sm shadow-brand-teal/30" />
          <div className="flex items-baseline gap-1.5">
            <span className="n4a-grad-text font-display text-lg font-bold tracking-tight">nirs4all</span>
            <span className="rounded-full border border-brand-teal/30 bg-brand-teal/10 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-brand-teal-d">
              web
            </span>
          </div>
        </div>

        {/* active dataset chip — always visible once loaded */}
        {dataset && summary && (
          <div className="ml-2 hidden items-center gap-2 rounded-full border border-border bg-background/60 px-3 py-1 md:flex">
            <Database className="size-3.5 text-brand-teal" />
            <span className="max-w-[14rem] truncate text-xs font-medium text-foreground">{datasetInfo?.name || dataset.targetName || 'dataset'}</span>
            <span className="font-mono text-[11px] text-muted-foreground">
              {summary.nSamples} samples × {summary.nFeatures} wavelengths
            </span>
            <span className="rounded-full bg-muted px-1.5 py-0.5 font-mono text-[10px] uppercase text-muted-foreground">{dataset.taskType}</span>
          </div>
        )}

        <div className="ml-auto flex items-center gap-2">
          <ServerWorkspacePanel
            input={{ pipeline, editor: { step: step === 'explain' ? 'predict' : step, theme }, dataset, datasetName: datasetInfo?.name, selectedRun: runs.find((run) => run.id === selectedRunId) ?? null, loadedModel, loadedModelArchive }}
            onRestore={onRestoreWorkspace}
            onDisconnect={clearServerSessionModel}
          />
          {running && (
            <span className="flex items-center gap-1.5 rounded-full border border-brand-teal/30 bg-brand-teal/5 px-2.5 py-1 text-xs font-medium text-brand-teal">
              <Loader2 className="size-3.5 animate-spin" /> running…
            </span>
          )}
          {!running && dataServed && (
            <span
              className="hidden items-center gap-1.5 rounded-full border border-brand-teal/30 bg-brand-teal/5 px-2.5 py-1 text-xs font-medium text-brand-teal lg:flex"
              title={`dag-ml-data ${dataServed.version ?? ''} · schema ${dataServed.fingerprints?.schema?.slice(0, 10) ?? ''}…`}
            >
              <Database className="size-3.5" /> data by dag-ml-data
            </span>
          )}
          {!running && dataFallback && (
            <span
              className="hidden items-center gap-1.5 rounded-full border border-brand-amber/40 bg-brand-amber/5 px-2.5 py-1 text-xs font-medium text-brand-amber lg:flex"
              title={dataFallback.error ? `dag-ml-data unavailable: ${dataFallback.error}` : 'dag-ml-data unavailable'}
            >
              <Database className="size-3.5" /> data: in-memory fallback
            </span>
          )}
          {!running && (
            <RuntimeEngineBadge
              lineage={lineage}
              icon={<Cpu className="size-3.5" />}
              className="hidden items-center gap-1.5 rounded-full border border-border bg-muted/50 px-2.5 py-1 text-xs font-medium text-muted-foreground sm:flex"
            />
          )}
          {!running && schedulerFallback && (
            <span
              className="hidden items-center gap-1.5 rounded-full border border-brand-amber/40 bg-brand-amber/5 px-2.5 py-1 text-xs font-medium text-brand-amber lg:flex"
              title={
                typeof schedulerFallback === 'object'
                  ? `${schedulerFallback.message}${schedulerFallback.mitigation ? ` — ${schedulerFallback.mitigation}` : ''}`
                  : 'dag-ml scheduler unavailable — ran the libn4m fold chain over dag-ml folds.'
              }
            >
              <Cpu className="size-3.5" /> CV: libn4m fallback
            </span>
          )}
          <a
            href="./nirs4all_multimodale/"
            aria-label="Open the multimodal laboratory"
            className="flex items-center gap-1.5 rounded-full border border-brand-teal/30 bg-brand-teal/5 px-3 py-1 text-xs font-medium text-brand-teal-d transition-colors hover:bg-brand-teal/10"
          >
            <GitBranch className="size-3.5" /> <span className="hidden sm:inline">Multimodal lab</span>
          </a>
          <button
            type="button"
            data-theme-toggle
            aria-label="Toggle dark mode"
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            className="flex size-8 items-center justify-center rounded-full border border-border bg-background/60 text-muted-foreground transition-colors hover:border-brand-teal/40 hover:text-foreground"
          >
            {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>
          <a
            href="https://nirs4all.org"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1.5 rounded-full border border-border bg-background/60 px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:border-brand-teal/40 hover:text-foreground"
          >
            <Sparkles className="size-3.5 text-brand-teal" /> nirs4all.org
          </a>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* ── workflow rail ───────────────────────────────────────────── */}
        {!workbench && <nav aria-label="Workflow" className="hidden w-60 shrink-0 flex-col border-r border-border/70 bg-sidebar/60 p-3 md:flex">
          <div className="space-y-1">
            {STEPS.map((s, i) => {
              const Icon = s.icon
              const isActive = step === s.id
              const isEnabled = enabled[s.id]
              const isDone = isEnabled && !isActive && stepIndex(step) > i
              return (
                <button
                  key={s.id}
                  type="button"
                  data-step={s.id}
                  disabled={!isEnabled}
                  onClick={() => go(s.id)}
                  className={cn(
                    'group relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-all',
                    isActive
                      ? 'bg-card text-foreground shadow-sm ring-1 ring-brand-teal/30'
                      : isEnabled
                        ? 'text-foreground/80 hover:bg-card/60'
                        : 'cursor-not-allowed text-muted-foreground/50',
                  )}
                >
                  <span
                    className={cn(
                      'flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors',
                      isActive ? 'bg-primary text-primary-foreground' : isDone ? 'bg-brand-teal/15 text-brand-teal' : 'bg-muted text-muted-foreground',
                    )}
                  >
                    {isEnabled ? <Icon className="size-4" /> : <Lock className="size-3.5" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="font-mono text-[10px] text-muted-foreground">{i + 1}</span>
                      <span className="truncate text-sm font-semibold">{s.label}</span>
                    </span>
                    <span className="block truncate text-[11px] text-muted-foreground">{s.hint}</span>
                  </span>
                </button>
              )
            })}
          </div>

          <div className="mt-auto space-y-3 px-1 pt-4">
            <div className="rounded-xl border border-border bg-background/50 p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-foreground">
                <Cpu className="size-3.5 text-brand-teal" /> Local WASM stack
              </div>
              <p className="mt-1 font-mono text-[10px] leading-relaxed text-muted-foreground">
                formats → io → dag-ml-data → dag-ml + methods
              </p>
              <p className="mt-1.5 text-[10px] text-muted-foreground">Data stays local unless you explicitly save it to a server workspace.</p>
            </div>
          </div>
        </nav>}

        {/* ── mobile step tabs ────────────────────────────────────────── */}
        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {earlier && <p role="status" className="px-4 py-2 text-sm">
            Runs and models from an earlier version remain in this browser and cannot be opened here.
            <button type="button" className="ml-3 underline" onClick={() => setEarlier(false)}>Dismiss</button>
          </p>}
          {!workbench && <div className="flex shrink-0 gap-1 overflow-x-auto border-b border-border/60 bg-card/40 px-3 py-2 md:hidden">
            {STEPS.map((s, i) => (
              <button
                key={s.id}
                type="button"
                data-step-mobile={s.id}
                disabled={!enabled[s.id]}
                onClick={() => go(s.id)}
                className={cn(
                  'shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition-colors',
                  step === s.id ? 'bg-primary text-primary-foreground' : enabled[s.id] ? 'bg-muted text-foreground' : 'text-muted-foreground/40',
                )}
              >
                {i + 1}. {s.label}
              </button>
            ))}
          </div>}

          {/* Keep the origin step mounted while its dedicated workbench is open. */}
          <div hidden={workbench !== null} className="min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto h-full max-w-6xl p-4 sm:p-6">
              <StepPanel
                step={step}
                dataset={dataset}
                summary={summary}
                datasetInfo={datasetInfo}
                pipeline={pipeline}
                runs={runs}
                selectedRun={selectedRun}
                runDataset={selectedRun ? runDatasets.current.get(selectedRun) ?? dataset : null}
                missingValues={missingValues}
                onMissingValues={setMissingValues}
                missingSpectra={missingSpectra}
                onMissingSpectra={setMissingSpectra}
                onSelectTarget={onSelectTarget}
                selectedScore={selectedScore}
                loadedModel={loadedModel}
                running={running}
                progress={progress}
                runLog={runLog}
                busy={busy}
                error={error}
                onDataset={onDataset}
                onLoadSample={onLoadSample}
                onImportModel={onImportModel}
                onOpenConfig={() => setConfigOpen(true)}
                onChangePipeline={setPipeline}
                onRun={onRun}
                onCancel={onCancel}
                onSelectScore={onSelect}
                onSelectRun={onSelectRun}
                onClearSelection={onClearSelection}
                onOpenPlayground={() => openWorkbench('playground')}
                onOpenInspector={() => openWorkbench('inspector')}
                selectedScoreId={selectedScore?.id ?? null}
                onGoDataset={() => go('dataset')}
                onGoPipeline={() => go('pipeline')}
                predictedRows={predictedRows}
                onPredicted={setPredictedRows}
                onPickModel={onPickModel}
                onGoPredict={() => go('predict')}
              />
            </div>
          </div>
          {/* Visited workbenches retain their pipeline, layout and selection while hidden. */}
          <div hidden={workbench === null} className="min-h-0 flex-1 overflow-auto">
            <section data-testid="n4a-workbench-page" data-workbench-view={workbench ?? undefined} aria-label={workbench === 'playground' ? 'Playground page' : 'Results Inspector page'} className="flex h-full min-h-0 flex-col p-4">
              <div className="mb-3 flex shrink-0 flex-wrap items-center gap-4">
                <button type="button" onClick={closeWorkbench} className="rounded-full border border-border px-4 py-2 text-sm font-semibold">
                  {workbench === 'playground' ? 'Back to Explore' : 'Back to Results'}
                </button>
                <h1 ref={workbenchHeading} tabIndex={-1} className="font-display text-xl font-semibold focus-visible:outline-2 focus-visible:outline-brand-teal">
                  {workbench === 'playground' ? 'Playground' : 'Results Inspector'}
                </h1>
              </div>
              <div hidden={workbench !== 'playground'} className="min-h-0 flex-1 overflow-auto">
                {openedWorkbenches.playground && dataset && summary && <PlaygroundPanel key={playgroundDatasetKey(dataset)} ds={dataset} summary={summary} onOpenConfig={() => setConfigOpen(true)} />}
              </div>
              <div hidden={workbench !== 'inspector'} className="min-h-0 flex-1 overflow-auto">
                {openedWorkbenches.inspector && runs.length > 0 && <ResultsWorkbench
                  runs={runs}
                  dataset={dataset}
                  datasetName={datasetInfo?.name ?? summary?.name ?? 'Imported results'}
                  engine={engine}
                  selectedRunId={selectedRunId}
                  selectedScoreId={selectedScore?.id ?? null}
                  onSelect={onSelect}
                  onSelectRun={onSelectRun}
                  onClearSelection={onClearSelection}
                />}
              </div>
            </section>
          </div>
        </main>
      </div>

      {dataset && <DatasetConfigDialog open={configOpen} ds={dataset} analysis={analysis} onOpenChange={setConfigOpen} onApply={applyConfigPatch} />}

      {/* ── footer — nirs4all family bar ────────────────────────────────── */}
      <footer className="shrink-0 border-t border-border-warm bg-paper/80">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <BrandMark className="size-6 shrink-0 rounded-[7px]" />
            <span className="text-xs text-muted-foreground">
              <span className="font-display font-semibold text-foreground">nirs4all</span> · NIRS modelling in your browser ·
              100% client-side WASM
            </span>
          </div>
          <nav className="flex items-center gap-4 text-xs font-medium text-muted-foreground">
            <a href="https://nirs4all.org" target="_blank" rel="noreferrer" className="transition-colors hover:text-brand-teal-d">nirs4all.org</a>
            <a href="https://formats.nirs4all.org" target="_blank" rel="noreferrer" className="transition-colors hover:text-brand-teal-d">formats</a>
            <a href="https://datasets.nirs4all.org" target="_blank" rel="noreferrer" className="transition-colors hover:text-brand-teal-d">datasets</a>
            <a href="./legal/" className="transition-colors hover:text-brand-teal-d">Licences</a>
            <a href="https://github.com/GBeurier/nirs4all-web" target="_blank" rel="noreferrer" className="transition-colors hover:text-brand-teal-d">GitHub</a>
          </nav>
        </div>
      </footer>
    </div>
  )
}

function stepIndex(id: StepId): number {
  return STEPS.findIndex((s) => s.id === id)
}

/** Header + body wrapper for a workbench panel. */
function Panel({ title, subtitle, icon: Icon, right, children }: { title: string; subtitle?: string; icon: typeof Upload; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="flex h-full min-h-0 flex-col">
      <div className="mb-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-accent text-brand-teal ring-1 ring-inset ring-brand-teal/15">
            <Icon className="size-5" />
          </span>
          <div>
            <h1 className="font-display text-xl font-bold tracking-tight text-foreground">{title}</h1>
            {subtitle ? <p className="text-sm text-muted-foreground">{subtitle}</p> : null}
          </div>
        </div>
        {right}
      </div>
      <div className="min-h-0 flex-1">{children}</div>
    </section>
  )
}

function LockedNote({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-full items-center justify-center">
      <div className="max-w-sm rounded-2xl border border-dashed border-border bg-card/50 p-8 text-center">
        <Lock className="mx-auto mb-3 size-6 text-muted-foreground/60" />
        <p className="text-sm text-muted-foreground">{children}</p>
      </div>
    </div>
  )
}

function ErrorBanner({ error }: { error: string | null }) {
  if (!error) return null
  return (
    <div role="alert" data-run-error className="mb-4 flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <span className="whitespace-pre-line">{error}</span>
    </div>
  )
}

function runPhaseText(progress: RunProgress | null): string {
  if (!progress) return 'Idle'
  switch (progress.phase) {
    case 'preprocess':
      return 'Preparing'
    case 'fit_cv':
      return 'Cross-validation'
    case 'select':
      return 'Selecting'
    case 'refit':
      return 'Refit'
    case 'predict':
      return 'Predicting'
    case 'done':
      return 'Done'
  }
}

function DatasetSessionBanner({
  info,
  summary,
  running,
  progress,
  runCount,
  onGoDataset,
  onCancel,
}: {
  info: DatasetSessionInfo | null
  summary: DatasetSummary
  running: boolean
  progress: RunProgress | null
  runCount: number
  onGoDataset: () => void
  onCancel: () => void
}) {
  const persistence =
    info?.kind === 'sample'
      ? 'Bundled sample: restored on reload with the saved pipeline.'
      : info?.kind === 'server'
        ? 'Server workspace dataset: kept in memory; reconnect and open the workspace after reload.'
        : 'Uploaded dataset: kept in memory for this browser session; reload requires re-upload.'
  const resultContext =
    runCount > 0
      ? `${runCount} result${runCount === 1 ? '' : 's'} ${runCount === 1 ? 'belongs' : 'belong'} to this loaded dataset.`
      : 'No result yet for this loaded dataset.'
  return (
    <div className="mb-4 rounded-xl border border-border bg-card/70 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Database className="size-4 shrink-0 text-brand-teal" />
            <span className="truncate text-sm font-semibold text-foreground">{info?.name ?? 'Current dataset'}</span>
            <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[10px] uppercase text-muted-foreground">
              {summary.nSamples} × {summary.nFeatures}
            </span>
            <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[10px] uppercase text-muted-foreground">{summary.taskType}</span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {persistence} {resultContext}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {running ? (
            <span data-running-status className="inline-flex items-center gap-2 rounded-full border border-brand-teal/30 bg-brand-teal/5 px-3 py-1.5 text-xs font-semibold text-brand-teal">
              <Loader2 className="size-3.5 animate-spin" />
              Running · {runPhaseText(progress)} {progress ? `${Math.round(progress.pct)}%` : ''}
            </span>
          ) : (
            <span className="rounded-full border border-border bg-background/60 px-3 py-1.5 text-xs text-muted-foreground">
              Ready{info?.loadedAt ? ` · loaded ${new Date(info.loadedAt).toLocaleTimeString()}` : ''}
            </span>
          )}
          {running ? (
            <button type="button" onClick={onCancel} className="rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted">
              Cancel
            </button>
          ) : (
            <button type="button" onClick={onGoDataset} className="rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted">
              Replace dataset
            </button>
          )}
        </div>
      </div>
      {running ? (
        <div className="mt-3 space-y-1.5" data-run-progress>
          <Progress value={progress?.pct ?? 0} aria-label="Overall run progress" />
          <div className="flex items-center justify-between gap-3 text-[11px] text-muted-foreground">
            <span className="min-w-0 truncate font-mono">{progress?.message ?? ''}</span>
            {progress?.variant ? (
              <span className="shrink-0 font-semibold tabular-nums text-foreground" data-run-variant>
                variant {progress.variant.index}/{progress.variant.total}
              </span>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}

interface StepPanelProps {
  step: StepId
  dataset: MaterializedDataset | null
  summary: DatasetSummary | null
  datasetInfo: DatasetSessionInfo | null
  pipeline: PipelineDSL
  runs: RunResult[]
  selectedRun: RunResult | null
  /** the view of the data the selected run executed on (its target, its left-out rows/columns) */
  runDataset: MaterializedDataset | null
  missingValues: MissingValuePolicy
  onMissingValues: (policy: MissingValuePolicy) => void
  missingSpectra: MissingSpectraChoice | null
  onMissingSpectra: (choice: MissingSpectraChoice) => void
  onSelectTarget: (name: string) => void
  selectedScore: ScoreNode | null
  loadedModel: LoadedModel | null
  running: boolean
  progress: RunProgress | null
  runLog: RunLogEntry[]
  busy: boolean
  error: string | null
  selectedScoreId: string | null
  onDataset: (ds: MaterializedDataset, name: string, a?: Analysis) => void
  onLoadSample: (sample?: SampleId) => void
  onImportModel: (file: File) => void
  onOpenConfig: () => void
  onChangePipeline: (p: PipelineDSL) => void
  onRun: () => void
  onCancel: () => void
  onSelectScore: (run: RunResult, score: ScoreNode) => void
  onSelectRun: (run: RunResult) => void
  onClearSelection: () => void
  onPickModel: (choice: ModelChoice) => void
  onOpenPlayground: () => void
  onOpenInspector: () => void
  onGoDataset: () => void
  onGoPipeline: () => void
  predictedRows: PredictedRows | null
  onPredicted: (rows: PredictedRows | null) => void
  onGoPredict: () => void
}

function StepPanel(props: StepPanelProps) {
  const { step, dataset, summary, datasetInfo, selectedRun, selectedScore, loadedModel } = props

  if (step === 'dataset') {
    return (
      <Panel title="Dataset" subtitle="Drop spectra or load a sample — decoded and inferred locally by nirs4all-formats + nirs4all-io." icon={Upload}>
        <div className="mb-5 flex items-start gap-3 rounded-2xl border border-brand-teal/20 bg-brand-teal/[0.06] p-4">
          <BrandMark className="mt-0.5 size-7 shrink-0 rounded-lg" />
          <p className="text-sm leading-relaxed text-foreground/90">
            <span className="font-display font-semibold text-foreground">nirs4all-web</span> is the browser
            prototype of <span className="font-medium">nirs4all-studio</span> — the whole NIRS modelling loop
            (explore → pipeline → cross-validate → predict) running 100% client-side. It runs on{' '}
            <span className="font-semibold text-brand-teal-d">DAG-ML</span> (Directed Acyclic Graph ML), the
            future cross-language engine written in <span className="font-semibold">Rust</span> for the nirs4all
            ecosystem, compiled to WebAssembly here alongside the <span className="font-mono text-[0.85em]">libn4m</span>{' '}
            numerical core. Data stays local unless you explicitly save it to a server workspace.
          </p>
        </div>
        <DatasetUpload onDataset={props.onDataset} onLoadSample={props.onLoadSample} onImportModel={props.onImportModel} busy={props.busy} error={props.error} />
      </Panel>
    )
  }

  if (step === 'explore') {
    if (!dataset || !summary) return <LockedNote>Load a dataset first.</LockedNote>
    return (
      <Panel
        title="Explore"
        subtitle="Spectra, target distribution and dataset health."
        icon={Database}
        right={
          <button
            type="button"
            onClick={props.onGoPipeline}
            className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
          >
            Build pipeline →
          </button>
        }
      >
        <DatasetSessionBanner
          info={datasetInfo}
          summary={summary}
          running={props.running}
          progress={props.progress}
          runCount={props.runs.length}
          onGoDataset={props.onGoDataset}
          onCancel={props.onCancel}
        />
        <button type="button" onClick={props.onOpenPlayground} className="mb-4 self-start rounded-full border border-border px-4 py-2 text-sm font-semibold">Open Playground</button>
        <DatasetView key={playgroundDatasetKey(dataset)} ds={dataset} summary={summary} pipeline={props.pipeline} cv={props.pipeline.cv} onOpenConfig={props.onOpenConfig} onSelectTarget={props.onSelectTarget} />
      </Panel>
    )
  }

  if (step === 'pipeline') {
    if (!dataset) return <LockedNote>Load a dataset first.</LockedNote>
    return (
      <Panel title="Pipeline" subtitle="Compose preprocessing + a model, then run cross-validation." icon={GitBranch}>
        <ErrorBanner error={props.error} />
        {summary ? (
          <DatasetSessionBanner
            info={datasetInfo}
            summary={summary}
            running={props.running}
            progress={props.progress}
            runCount={props.runs.length}
            onGoDataset={props.onGoDataset}
            onCancel={props.onCancel}
          />
        ) : null}
        <RunSettings ds={dataset} missingValues={props.missingValues} missingSpectra={props.missingSpectra} disabled={props.running} onTarget={props.onSelectTarget} onMissingValues={props.onMissingValues} onMissingSpectra={props.onMissingSpectra} />
        <PipelineBuilder
          dataset={dataset}
          pipeline={props.pipeline}
          taskType={dataset.taskType}
          datasetLabel={datasetInfo?.name ?? summary?.name ?? dataset.targetName}
          running={props.running}
          progress={props.progress}
          runLog={props.runLog}
          onChange={props.onChangePipeline}
          onRun={props.onRun}
          onCancel={props.onCancel}
        />
      </Panel>
    )
  }

  if (step === 'results') {
    if (props.runs.length === 0) return <LockedNote>Run a pipeline to see results.</LockedNote>
    return (
      <Panel
        title="Results"
        subtitle="Refit, cross-validation and per-fold scores. Click a score to inspect residuals."
        icon={LineChart}
        right={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={props.onRun}
              disabled={props.running}
              className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {props.running ? <Loader2 className="size-3.5 animate-spin" /> : <Play className="size-3.5" />}
              {props.running ? 'Running' : 'Run again'}
            </button>
            <span className="rounded-full border border-border px-3 py-1 text-sm text-muted-foreground">{props.runs.length} run{props.runs.length === 1 ? '' : 's'}</span>
          </div>
        }
      >
        {summary ? (
          <DatasetSessionBanner
            info={datasetInfo}
            summary={summary}
            running={props.running}
            progress={props.progress}
            runCount={props.runs.length}
            onGoDataset={props.onGoDataset}
            onCancel={props.onCancel}
          />
        ) : null}
        <ExecutionLog runLog={props.runLog} />
        <button type="button" onClick={props.onOpenInspector} className="mb-4 self-start rounded-full border border-border px-4 py-2 text-sm font-semibold">Open Results Inspector</button>
        <ResultsNotices runs={props.runs} dataset={dataset} datasetName={datasetInfo?.name ?? summary?.name ?? 'Imported results'} />
        <ResultsList runs={props.runs} engine={engine} selectedRunId={selectedRun?.id ?? null} selectedScoreId={props.selectedScoreId} onSelect={props.onSelectScore} onSelectRun={props.onSelectRun} onClearSelection={props.onClearSelection} />
        {selectedRun && (selectedScore ? <div className="mt-4"><ResultsVisualization run={selectedRun} score={selectedScore} /></div>
          : <p role="status" data-testid="n4a-score-placeholder" className="mt-4 rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
            {defaultEvaluationScore(selectedRun) ? 'Select an owner score to inspect predictions. Evaluated variants do not carry the selected variant’s predictions.' : 'Training resubstitution scores are hidden. Enable “Show training resubstitution scores” to inspect training evaluation.'}
          </p>)}
      </Panel>
    )
  }

  // predict / explain — from the selected run's model, or a model imported from a .n4a bundle
  const predictModel = selectedRun ? selectedRun.model : loadedModel?.model
  const predictName = selectedRun ? selectedRun.pipelineName : loadedModel?.name
  const modelKey = selectedRun ? `run:${selectedRun.id}` : 'imported'
  const modelPicker = (
    <div className="mb-4 max-w-3xl">
      <ModelPicker runs={props.runs} selectedRunId={selectedRun?.id ?? null} importedName={loadedModel?.name ?? null} onChange={props.onPickModel} />
    </div>
  )
  if (step === 'explain') {
    if (!predictModel || !predictName) return <LockedNote>Run a pipeline first, or load a saved .n4a model — then explain its predictions.</LockedNote>
    // Only the view of the data the selected run was fitted on supplies partitions, background and axis.
    const runDataset = props.runDataset
    return (
      <Panel title="Explain" subtitle="Which spectral regions drive the model's predictions — SHAP-family attributions, local linear views and model internals (coefficients, VIP), computed in your browser and compared side by side." icon={Microscope}>
        {modelPicker}
        <ExplainPanel
          key={modelKey}
          model={predictModel}
          sourceName={predictName}
          targetName={selectedRun?.targetName ?? loadedModel?.targetName}
          targetNames={modelTargetNames(predictModel)}
          engine={engine}
          dataset={runDataset}
          predicted={props.predictedRows}
          axis={explainAxisFor(predictModel, runDataset)}
          onGoPredict={props.onGoPredict}
        />
      </Panel>
    )
  }
  if (!predictModel || !predictName) return <LockedNote>Run a pipeline first, or load a saved .n4a model — then predict on new spectra.</LockedNote>
  return (
    <Panel title="Predict" subtitle="Score new spectra with the selected model — drag a CSV in, or load a saved .n4a model." icon={Sparkles}>
      {modelPicker}
      <PredictionPanel key={modelKey} model={predictModel} sourceName={predictName} targetName={selectedRun?.targetName ?? loadedModel?.targetName} engine={engine} onImportModel={props.onImportModel} onPredicted={props.onPredicted} />
    </Panel>
  )
}
