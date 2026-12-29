import { loadSampleDataset } from '@/data/samples'
import { renameTarget, setTargetTask } from '@/data/targets'
import { ingestFiles, ioRetainedOf } from '@/data/wasm-io'
import { expect, it, vi } from 'vitest'
import { open_n4a_container } from 'nirs4all'
import { createWebWorkspaceArchive, readWebWorkspaceArchive, type WebWorkspaceInput } from './serverWorkspace'

it('rejects another internally valid same-size Core workspace before applying restored state', async () => {
  const input = (name: string): WebWorkspaceInput => ({
    pipeline: { name, steps: [] }, editor: { step: 'dataset', theme: 'light' },
    dataset: null, selectedRun: null, loadedModel: null, loadedModelArchive: null,
  })
  const consent = { includeDataset: false, includeModel: false, allowTrainingRows: false }
  const engine = { exportModel: vi.fn() }
  const expected = await createWebWorkspaceArchive(input('Workspace A'), consent, engine)
  const substitute = await createWebWorkspaceArchive(input('Workspace B'), consent, engine)
  expect(substitute.size).toBe(expected.size)
  const first = await open_n4a_container(expected)
  const second = await open_n4a_container(substitute)
  let expectedSha = ''
  try {
    expect(first.kind).toBe('external')
    expect(second.kind).toBe('external')
    expectedSha = first.view().readability.container_sha256
    expect(second.view().readability.container_sha256).not.toBe(expectedSha)
  } finally {
    first.close()
    second.close()
  }
  const valid = await readWebWorkspaceArchive(expected, expectedSha)
  expect(valid.pipeline.name).toBe('Workspace A')
  const onRestore = vi.fn()
  await expect(readWebWorkspaceArchive(substitute, expectedSha).then(onRestore)).rejects.toThrow(/server artifact SHA-256/)
  expect(onRestore).not.toHaveBeenCalled()
})

it('reopens a single Core file record with the edited task, name and partitions', async () => {
  const dataset = renameTarget(setTargetTask(await loadSampleDataset('beer'), 'multiclass'), 'renamed')
  // The page can hold out rows that the files declare for training.
  dataset.partitions = dataset.partitions.map((p, i) => i % 5 ? p : 'test')
  const record = ioRetainedOf(dataset)!.record
  expect(typeof record).toBe('string')
  const archive = await createWebWorkspaceArchive({
    pipeline: { name: 'files', steps: [] }, editor: { step: 'dataset', theme: 'light' },
    dataset, selectedRun: null, loadedModel: null, loadedModelArchive: null,
  }, { includeDataset: true, includeModel: false, allowTrainingRows: false }, { exportModel: vi.fn() })
  const container = await open_n4a_container(archive)
  try {
    const { dataset: restored } = await readWebWorkspaceArchive(archive, container.view().readability.container_sha256)
    expect(ioRetainedOf(restored!)!.record).toEqual(record)
    expect(restored!.targetName).toBe('renamed')
    expect(restored!.taskType).toBe('multiclass')
    expect(restored!.classes).toEqual(dataset.classes)
    expect(restored!.sampleIds).toEqual(dataset.sampleIds)
    expect(restored!.partitions).toEqual(dataset.partitions)
    expect(restored!.X).toEqual(dataset.X)
  } finally {
    container.close()
  }
})

it('retains the fold membership stored alongside the file record', async () => {
  const csv = (name: string, text: string) => ({ name, bytes: new TextEncoder().encode(text) })
  const { dataset } = await ingestFiles([
    csv('Xcal.csv', 'a;b\n1;2\n3;4\n5;6\n7;8'), csv('Ycal.csv', 'y\n1.2\n2.2\n3.2\n4.2'),
    csv('folds.csv', 'fold_0,fold_1\n0,2\n1,3'),
  ], 'folder')
  expect(dataset.folds).toHaveLength(2)
  const archive = await createWebWorkspaceArchive({
    pipeline: { name: 'files', steps: [] }, editor: { step: 'dataset', theme: 'light' },
    dataset, selectedRun: null, loadedModel: null, loadedModelArchive: null,
  }, { includeDataset: true, includeModel: false, allowTrainingRows: false }, { exportModel: vi.fn() })
  const container = await open_n4a_container(archive)
  try {
    const restored = await readWebWorkspaceArchive(archive, container.view().readability.container_sha256)
    expect(restored.dataset?.folds).toEqual(dataset.folds)
  } finally {
    container.close()
  }
})
