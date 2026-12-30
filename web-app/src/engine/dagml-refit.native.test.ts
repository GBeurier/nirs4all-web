// Mandatory fresh-WASM witnesses. No skips and no replacement numerical estimator.
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { initSync as initDagMl } from './wasm/dagml/dag_ml_wasm.js'
import { initSync as initData } from './wasm/dagml-data/dag_ml_data_wasm.js'
import { initSync as initDatasets } from './wasm/datasets/nirs4all_datasets_wasm.js'
import { loadSampleDataset, type SampleId } from '@/data/samples'
import { ioRetainedOf } from '@/data/wasm-io'
import { loadLibn4mBackend } from './backends'
import { DagMlEngine } from './dagml-engine'
import { MainEngine } from './main-engine'
import { loadDagMl } from './dagml'
import { PHYSICAL_CLASSIFICATION_REFUSAL, carrierFingerprint, refitWithDagMl, replayWithDagMl, type NativeRefitState } from './dagml-refit'
import { buildNativeFolds } from './grouped-cv'
import { datasetRelations } from './relations'
import { trainRowsOf, testRowsOf } from './partition'
import { exportPipeline, predictPipelineMatrix, type FittedState } from './orchestrate'
import type { PipelineDSL } from './types'

beforeAll(() => {
  initDagMl({ module: readFileSync(new URL('./wasm/dagml/dag_ml_wasm_bg.wasm', import.meta.url)) })
  initData({ module: readFileSync(new URL('./wasm/dagml-data/dag_ml_data_wasm_bg.wasm', import.meta.url)) })
  initDatasets({ module: readFileSync(new URL('./wasm/datasets/nirs4all_datasets_wasm_bg.wasm', import.meta.url)) })
})
const pipeline: PipelineDSL = { name: 'native browser package', steps: [], model: { id: 'm', type: 'n4m:models.regularized.ridge', params: { alpha: 1 } } }
describe('native browser full REFIT and PREDICT', () => {
  it.each<SampleId>(['corn', 'anopheles'])('fits once on genuine Train and replays/export-imports %s without fitting', async (sample) => {
    const ds = await loadSampleDataset(sample)
    const backend = await loadLibn4mBackend()
    const fit = vi.spyOn(backend, 'fit')
    const train = trainRowsOf(ds), heldout = testRowsOf(ds)
    const { fitted, pred } = await refitWithDagMl(ds, pipeline, backend, train, heldout)
    expect(fit).toHaveBeenCalledTimes(1)
    const state = (fitted.state as FittedState & { nativeRefit: NativeRefitState }).nativeRefit
    const pkg = JSON.parse(state.packageJson)
    // One scan per physical sample here: p{i} is the physical-sample handle of row i.
    expect(pkg.training_sample_ids).toEqual(train.map((i) => `p${i}`))
    expect(pkg.training_relations.records.every((r: { sample_id: string }) => !heldout.some((i) => r.sample_id === `p${i}`))).toBe(true)
    expect(pkg.artifacts).toHaveLength(1)
    expect(pkg.artifacts[0].load_mode).toBe('host_sidecar')
    const canonical = exportPipeline(fitted, true, backend)
    const { nativeRefit: _native, ...canonicalState } = canonical.state as FittedState & { nativeRefit: NativeRefitState }
    const bytes = new TextEncoder().encode(JSON.stringify({ dsl: canonical.dsl, taskType: canonical.taskType,
      nFeatures: canonical.nFeatures, features: canonical.features, classes: canonical.classes, state: canonicalState }))
    expect(pkg.artifacts[0].record.artifact).toMatchObject({ id: state.artifactId,
      content_fingerprint: await carrierFingerprint(fitted, backend), size_bytes: bytes.byteLength })
    expect(state.carrierSha256).toBe(pkg.artifacts[0].record.artifact.content_fingerprint)
    const input = Float64Array.from(heldout.flatMap((i) => Array.from(ds.X.subarray(i * ds.nFeatures, (i + 1) * ds.nFeatures))))
    const replay = await replayWithDagMl(fitted, input, heldout.length, ds.nFeatures, backend, fitted.features?.names)
    expect(Array.from(replay.data)).toEqual(Array.from(pred.data))
    // With >10 rows native IDs sort lexically (s1,s10,s2); public predictions
    // must still match the original input order, including class columns.
    expect(heldout.length).toBeGreaterThan(10)
    const direct = predictPipelineMatrix(fitted, input, heldout.length, ds.nFeatures, backend, fitted.features?.names)
    expect(Array.from(replay.data)).toEqual(Array.from(direct.data))
    expect(fit).toHaveBeenCalledTimes(1)
    const shared = await new DagMlEngine().exportModel(fitted, { allowTrainingRows: false })
    const restored = structuredClone(shared)
    expect((restored.state as { nativeRefit: NativeRefitState }).nativeRefit.packageJson).toBe(state.packageJson)
    const output = await new MainEngine({ profile: 'strict-wasm' }).predict(restored, input, heldout.length, ds.nFeatures, fitted.features?.names)
    expect(output.values).toHaveLength(heldout.length)
    if (ds.taskType !== 'regression') expect(output.labels?.every((label) => fitted.classes!.includes(label))).toBe(true)
    expect(fit).toHaveBeenCalledTimes(1)
    // Imported carrier mutation is refused before model calls; export cannot reseal it.
    restored.dsl.model!.params.alpha = 9
    await expect(replayWithDagMl(restored, input, heldout.length, ds.nFeatures, backend)).rejects.toThrow(/sidecar/)
    await expect(new DagMlEngine().exportModel(restored, { allowTrainingRows: false })).rejects.toThrow(/modified/)
    fit.mockRestore()
  })
  it('refuses Meat pairs on the direct REFIT route without native class voting', async () => {
    const ds = await loadSampleDataset('meat')
    const backend = await loadLibn4mBackend()
    await expect(refitWithDagMl(ds, pipeline, backend, trainRowsOf(ds), testRowsOf(ds)))
      .rejects.toThrow(PHYSICAL_CLASSIFICATION_REFUSAL)
  })
  it('native GroupKFold keeps whole unequal groups disjoint and validates every Train ID once', async () => {
    const ds = await loadSampleDataset('corn')
    const train = trainRowsOf(ds)
    const heldout = testRowsOf(ds)
    expect([...new Set(ds.partitionNames)]).toEqual(['test', 'train'])
    expect(ds.partitions[0]).toBe('test')
    expect(Math.min(...train)).toBe(heldout.length)
    ds.groupIds = ds.partitions.map((partition, i) => `${partition}-group-${Math.floor(i / 3)}`)
    const dagml = await loadDagMl()
    const folds = buildNativeFolds(dagml, ds, { folds: 3, seed: 42 }, train)
    expect(() => dagml.validate_fold_set_json(JSON.stringify(folds))).not.toThrow()
    const overlapping = structuredClone(folds)
    overlapping.folds[0].train_sample_ids.push(overlapping.folds[0].validation_sample_ids[0])
    expect(() => dagml.validate_fold_set_json(JSON.stringify(overlapping))).toThrow()
    const validation = folds.folds.flatMap((f) => f.validation_sample_ids)
    expect([...validation].sort()).toEqual(train.map((i) => `p${i}`).sort())
    for (const fold of folds.folds) {
      const trainGroups = new Set(fold.train_sample_ids.map((id) => folds.sample_groups[id]))
      expect(fold.validation_sample_ids.every((id) => !trainGroups.has(folds.sample_groups[id]))).toBe(true)
    }
    const result = await new MainEngine({ profile: 'strict-wasm' }).run(ds, { ...pipeline, cv: { strategy: 'group', folds: 3, seed: 42 } })
    expect(result.lineage).toMatchObject({ executed: true, refitExecuted: true })
    expect(result.diagnostics ?? []).toEqual([])
    expect(result.cv!.predictions.map((r) => r.sampleId).sort()).toEqual(train.map((i) => ds.sampleIds[i]).sort())
    expect(result.folds.flatMap((f) => f.predictions.map((r) => r.sampleId)).sort()).toEqual(train.map((i) => ds.sampleIds[i]).sort())
    expect(result.refit.predictions.map((r) => r.sampleId).sort()).toEqual(heldout.map((i) => ds.sampleIds[i]).sort())
    const pkg = JSON.parse((result.model.state as { core: string }).core).package
    const scopes = pkg.training_influence.entries.filter((e: { kind: string }) => e.kind === 'model_fit')
    const expected = [...result.folds.map(f => train.filter(i => !f.predictions.some(p => p.sampleId === ds.sampleIds[i]))), train]
    expect(scopes.map((e: { physical_sample_ids: string[] }) => e.physical_sample_ids.slice().sort()))
      .toEqual(expected.map(indices => indices.map(i => 's' + i).sort()))
  })
  it('refuses a valid foreign learned state even after the local carrier is resealed', async () => {
    const ds = await loadSampleDataset('corn')
    const backend = await loadLibn4mBackend()
    const train = trainRowsOf(ds), heldout = testRowsOf(ds)
    const original = await refitWithDagMl(ds, pipeline, backend, train, heldout)
    const other = { ...ds, y: Float64Array.from(ds.y) }
    for (const i of train) other.y[i] = 3 * ds.y[i] + 17
    const donor = await refitWithDagMl(other, pipeline, backend, train, heldout)
    expect(Array.from(donor.pred.data)).not.toEqual(Array.from(original.pred.data))
    const transplanted = structuredClone(await new DagMlEngine().exportModel(original.fitted, { allowTrainingRows: false }))
    const target = transplanted.state as FittedState & { nativeRefit: NativeRefitState }
    target.model = structuredClone((donor.fitted.state as FittedState).model)
    // The replacement is genuine, independently fitted N4ME, not damaged bytes.
    const input = Float64Array.from(heldout.flatMap((i) => Array.from(ds.X.subarray(i * ds.nFeatures, (i + 1) * ds.nFeatures))))
    expect(Array.from(backend.predict(target.model, { data: input, rows: heldout.length, cols: ds.nFeatures }).data))
      .toEqual(Array.from(donor.pred.data))
    const originalPackage = target.nativeRefit.packageJson
    const dagml = await loadDagMl()
    expect(() => dagml.validate_initial_full_refit_package_json(originalPackage)).not.toThrow()
    target.nativeRefit.carrierSha256 = await carrierFingerprint(transplanted, backend)
    const reference = JSON.parse(originalPackage).artifacts[0].record.artifact
    expect(target.nativeRefit.carrierSha256).not.toBe(reference.content_fingerprint)
    const predict = vi.spyOn(backend, 'predict')
    try {
      await expect(replayWithDagMl(transplanted, input, heldout.length, ds.nFeatures, backend)).rejects.toThrow(/sidecar differs/)
      expect(predict).not.toHaveBeenCalled()
      await expect(new DagMlEngine().exportModel(transplanted, { allowTrainingRows: false })).rejects.toThrow(/modified/)
      expect(target.nativeRefit.packageJson).toBe(originalPackage)
    } finally {
      predict.mockRestore()
    }
  })
  it('keeps native grouped training scopes while excluding augmentations from real OOF and held-out scoring', async () => {
    const ds = await loadSampleDataset('corn')
    const train = trainRowsOf(ds), heldout = testRowsOf(ds)
    ds.groupIds = ds.partitions.map((partition, i) => `${partition}-group-${Math.floor(i / 3)}`)
    ds.originIds = ds.sampleIds.map(() => null)
    ds.augmented = ds.sampleIds.map(() => false)
    const child = train[1], origin = train[0], testChild = heldout[1], testOrigin = heldout[0]
    for (const [augmented, parent] of [[child, origin], [testChild, testOrigin]]) {
      ds.groupIds[augmented] = ds.groupIds[parent]
      ds.originIds[augmented] = ds.sampleIds[parent]
      ds.augmented[augmented] = true
    }
    const dagml = await loadDagMl()
    const relations = datasetRelations(ds)
    const groups = Object.fromEntries(train.map((i) => [`p${i}`, relations[i].group_id]))
    const native = JSON.parse(dagml.group_kfold_split_json('{"n_splits":3}', JSON.stringify(Object.keys(groups)), JSON.stringify(groups), 'outer'))
    const folds = buildNativeFolds(dagml, ds, { folds: 3, seed: 42 }, train)
    expect(folds.partition_mode).toBe('resampled')
    expect(() => dagml.validate_fold_set_json(JSON.stringify(folds))).not.toThrow()
    const wronglyPartitioned = structuredClone(folds)
    delete wronglyPartitioned.partition_mode
    expect(() => dagml.validate_fold_set_json(JSON.stringify(wronglyPartitioned))).toThrow()
    for (let i = 0; i < folds.folds.length; i++) {
      expect(folds.folds[i].train_sample_ids).toEqual(native.folds[i].train_sample_ids)
      expect(folds.folds[i].validation_sample_ids).toEqual(native.folds[i].validation_sample_ids.filter((id: string) => id !== `p${child}`))
    }
    expect(folds.folds.some((fold) => fold.train_sample_ids.includes(`p${child}`))).toBe(true)
    const validation = folds.folds.flatMap((fold) => fold.validation_sample_ids)
    expect([...validation].sort()).toEqual(train.filter((i) => i !== child).map((i) => `p${i}`).sort())
    const result = await new MainEngine({ profile: 'strict-wasm' }).run(ds, { ...pipeline, cv: { folds: 3, seed: 42 } })
    expect(result.lineage).toMatchObject({ executed: true, refitExecuted: true })
    expect(result.diagnostics ?? []).toEqual([])
    expect(result.cv!.predictions.map((row) => row.sampleId).sort()).toEqual(train.filter((i) => i !== child).map((i) => ds.sampleIds[i]).sort())
    expect(result.folds.flatMap((fold) => fold.predictions.map((row) => row.sampleId)).sort()).toEqual(result.cv!.predictions.map((row) => row.sampleId).sort())
    expect(result.refit.predictions.map((row) => row.sampleId).sort()).toEqual(heldout.filter((i) => i !== testChild).map((i) => ds.sampleIds[i]).sort())
    const pkg = JSON.parse((result.model.state as FittedState & { nativeRefit: NativeRefitState }).nativeRefit.packageJson)
    expect(pkg.training_sample_ids).toEqual(train.map((i) => `p${i}`))
    ds.y[child] = ds.y[origin]
    ds.y[testChild] = ds.y[testOrigin]
    const linked = await new MainEngine().run(ds, { ...pipeline, cv: { folds: 3, seed: 42 } })
    expect(linked.cv!.predictions).toHaveLength(train.length - 1)
    expect(linked.refit.predictions).toHaveLength(heldout.length - 1)
    // Core lists only original rows in the fold set. Change the training
    // copy and check its influence only when the parent is in the fit.
    ds.X[child * ds.nFeatures] += 10
    const edited = await new MainEngine().run(ds, { ...pipeline, cv: { folds: 3, seed: 42 } })
    for (const [i, fold] of linked.folds.entries()) {
      const validation = fold.predictions.some(row => row.sampleId === ds.sampleIds[origin])
      const changed = fold.predictions.some((row, j) => row.predicted !== edited.folds[i].predictions[j].predicted)
      expect(changed).toBe(!validation)
    }
    const noCv = await new MainEngine({ profile: 'strict-wasm' }).run(ds, pipeline)
    expect(noCv.cv).toBeUndefined()
    expect(noCv.folds).toEqual([])
    expect(noCv.refit.predictions.map((row) => row.sampleId).sort()).toEqual(result.refit.predictions.map((row) => row.sampleId).sort())
  })
})
