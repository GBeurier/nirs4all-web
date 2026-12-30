import { useEffect, useState } from 'react'
import { CheckCircle2, Database, Settings2, XCircle } from 'lucide-react'
import type { TaskType } from '@/engine/types'
import type { DatasetConfigDialogProps } from '@/components/contracts'
import { validateSpec } from '@/data/wasm-io'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/app/components/ui/dialog'
import { Button } from '@/app/components/ui/button'
import { Input } from '@/app/components/ui/input'
import { Label } from '@/app/components/ui/label'
import { Slider } from '@/app/components/ui/slider'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/components/ui/select'
import { hasTestPartition } from './_helpers'
import { repetitionCandidates } from '@/engine/relations'
import { inferTargetTask } from '@/data/targets'
import { TargetSelect } from './TargetSelect'

const NO_REPETITION = '__none__'

const TASK_OPTIONS: { value: TaskType; label: string }[] = [
  { value: 'regression', label: 'Regression' },
  { value: 'binary', label: 'Binary classification' },
  { value: 'multiclass', label: 'Multiclass classification' },
]

/**
 * Controlled dataset config dialog. Edits the target (its display name for a single-target
 * dataset, the projected target when nirs4all-io assembled several), the task type, and (only
 * when there is no test split) the train/test fraction. Emits a patch on Apply;
 * the host applies it to the dataset — this component never mutates ds.
 */
export function DatasetConfigDialog({ open, ds, analysis, onOpenChange, onApply }: DatasetConfigDialogProps) {
  const needsSplit = !hasTestPartition(ds) && !ds.groupIds
  const severalTargets = (ds.targets?.length ?? 0) > 1
  const [targetName, setTargetName] = useState(ds.targetName)
  const [taskType, setTaskType] = useState<TaskType>(ds.taskType)
  // Another target comes with its own task type (the user's earlier choice for it, else inferred).
  const chooseTarget = (name: string) => {
    setTargetName(name)
    const target = ds.targets?.find((candidate) => candidate.name === name)
    if (target) setTaskType(name === ds.targetName ? ds.taskType : inferTargetTask(target))
  }
  const [testFraction, setTestFraction] = useState(0.2)
  const [repetition, setRepetition] = useState(ds.repetition ?? NO_REPETITION)
  const candidates = repetitionCandidates(ds)
  const [specValid, setSpecValid] = useState<{ ok: boolean; error?: string } | null>(null)

  const plan = analysis?.plan ?? null
  const axisUnitDiffers = plan?.axis?.unit && plan.axis.unit !== ds.axisUnit

  // Re-sync local state whenever the dialog (re)opens or the dataset changes.
  useEffect(() => {
    if (open) {
      setTargetName(ds.targetName)
      setTaskType(ds.taskType)
      setTestFraction(0.2)
      setRepetition(ds.repetition ?? NO_REPETITION)
    }
  }, [open, ds])

  // Validate the inferred DatasetSpec against the nirs4all-io schema (WASM path only).
  useEffect(() => {
    let live = true
    if (open && plan?.resolved_spec) {
      validateSpec(plan.resolved_spec).then((r) => live && setSpecValid(r))
    } else {
      setSpecValid(null)
    }
    return () => {
      live = false
    }
  }, [open, plan])

  const apply = () => {
    onApply({
      ...(severalTargets ? { target: targetName } : { targetName: targetName.trim() || ds.targetName }),
      taskType,
      ...(needsSplit ? { testFraction } : {}),
      ...(repetition !== (ds.repetition ?? NO_REPETITION) ? { repetition: repetition === NO_REPETITION ? null : repetition } : {}),
    })
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent text-brand-teal">
              <Settings2 className="h-4 w-4" />
            </span>
            Configure dataset
          </DialogTitle>
          <DialogDescription>
            Tune how the target is interpreted before building a pipeline.
          </DialogDescription>
          {ds.groupIds ? <p className="text-xs text-muted-foreground">Declared groups are preserved for native grouped CV. Upload group-safe Train/Test files; the row-wise test-fraction split is disabled.</p> : null}
        </DialogHeader>

        <div className="space-y-5 py-1">
          <div className="space-y-2">
            <Label htmlFor="config-target">{severalTargets ? 'Target' : 'Target name'}</Label>
            {severalTargets ? (
              <div><TargetSelect id="config-target" ds={ds} value={targetName} onChange={chooseTarget} className="w-full" /></div>
            ) : (
              <Input
                id="config-target"
                value={targetName}
                onChange={(e) => setTargetName(e.target.value)}
                placeholder="e.g. protein"
              />
            )}
            <p className="text-xs text-muted-foreground">
              {severalTargets
                ? `The dataset keeps its ${ds.targets!.length} targets. This one is shown in the views and proposed in the run settings; the task type below applies to it.`
                : 'The reference property being modelled.'}
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="config-task">Task type</Label>
            <Select value={taskType} onValueChange={(v) => setTaskType(v as TaskType)}>
              <SelectTrigger id="config-task" className="w-full">
                <SelectValue placeholder="Select a task" />
              </SelectTrigger>
              <SelectContent>
                {TASK_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Regression predicts a continuous value; classification predicts a class.
            </p>
          </div>

          {candidates.length > 0 && (
            <div className="space-y-2">
              <Label htmlFor="config-repetition">Repetition column</Label>
              <Select value={repetition} onValueChange={setRepetition}>
                <SelectTrigger id="config-repetition" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_REPETITION}>None</SelectItem>
                  {candidates.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                The column naming the physical sample of each spectrum, across the whole dataset. Its scans stay in one cross-validation fold and are scored as one sample; a sample in both Train and Test is refused, and every fitted or scored scan needs a value.
              </p>
            </div>
          )}

          {needsSplit && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label htmlFor="config-split">Test fraction</Label>
                <span className="font-mono text-sm font-semibold text-brand-teal">
                  {(testFraction * 100).toFixed(0)}%
                </span>
              </div>
              <Slider
                id="config-split"
                min={0}
                max={0.5}
                step={0.05}
                value={[testFraction]}
                onValueChange={([v]) => setTestFraction(v)}
              />
              <p className="text-xs text-muted-foreground">
                No test partition was detected — hold out this fraction of samples for evaluation.
              </p>
            </div>
          )}

          {plan && (
            <div className="space-y-3 rounded-xl border border-border bg-muted/40 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Database className="h-4 w-4 text-brand-teal" />
                nirs4all-io inference
                {analysis?.readers?.count ? (
                  <span className="ml-auto rounded-full bg-card px-2 py-0.5 text-xs font-normal text-muted-foreground">
                    {analysis.readers.count} readers
                  </span>
                ) : null}
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {([
                  ['Structure', plan.structure],
                  ['Signal', plan.signal_type],
                  ['Task', plan.task_type],
                ] as const).map(([label, d]) =>
                  d?.value ? (
                    <div key={label} className="rounded-lg bg-card px-3 py-2">
                      <div className="text-muted-foreground">{label}</div>
                      <div className="font-mono text-foreground">
                        {d.value}
                        {typeof d.score === 'number' && (
                          <span className="text-muted-foreground"> · {(d.score * 100).toFixed(0)}%</span>
                        )}
                      </div>
                    </div>
                  ) : null,
                )}
                {plan.axis?.n ? (
                  <div className="rounded-lg bg-card px-3 py-2">
                    <div className="text-muted-foreground">{axisUnitDiffers ? 'Inferred axis' : 'Axis'}</div>
                    <div className="font-mono text-foreground">
                      {plan.axis.n} pts {plan.axis.unit ? `(${plan.axis.unit})` : ''}
                    </div>
                    {axisUnitDiffers && <div>Loaded axis: {ds.nFeatures} pts ({ds.axisUnit})</div>}
                  </div>
                ) : null}
              </div>
              {specValid && (
                <div
                  className={`flex items-center gap-2 text-xs ${specValid.ok ? 'text-brand-green' : 'text-destructive'}`}
                >
                  {specValid.ok ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                  {specValid.ok ? 'DatasetSpec valid against the nirs4all-io schema' : `Spec invalid: ${specValid.error}`}
                </div>
              )}
              {plan.warnings && plan.warnings.length > 0 && (
                <ul className="list-inside list-disc space-y-0.5 text-xs text-brand-amber">
                  {plan.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              )}
              {plan.recommendations && plan.recommendations.length > 0 && (
                <ul className="list-inside list-disc space-y-0.5 text-xs text-muted-foreground">
                  {plan.recommendations.slice(0, 3).map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={apply}>Apply</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
