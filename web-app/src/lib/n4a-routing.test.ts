import { beforeEach, expect, it, vi } from 'vitest'
import { parseN4aFile } from './n4a'

const route = vi.hoisted(() => ({
  manifest: {} as Record<string, unknown>,
  read_archive: vi.fn(async () => new Uint8Array([1])),
  close: vi.fn(),
  nativeImport: vi.fn(),
}))
vi.mock('nirs4all', async (importOriginal) => ({
  ...await importOriginal<typeof import('nirs4all')>(),
  load_model: route.nativeImport,
  open_n4a_container: async () => ({
    manifest_bytes: () => new TextEncoder().encode(JSON.stringify(route.manifest)),
    read_archive: route.read_archive,
    close: route.close,
  }),
}))

const nativeFeature = 'native-workflow@1'
const prediction = { id: 'predict-external', owner: 'dag-ml', operation: 'predict-external', root_artifact: 'model', required_features: [nativeFeature] }
const calibration = { ...prediction, id: 'calibrate-external', operation: 'calibrate-external' }
const file = () => new File([new Uint8Array([1])], 'arbitrary-name.bin')

beforeEach(() => {
  vi.clearAllMocks()
  route.manifest = { required_features: [], artifacts: [], links: [], entrypoints: [] }
})

it('delegates a declared prediction operation to the native validator even without global features', async () => {
  route.manifest.entrypoints = [prediction, { ...calibration, required_features: ['unrelated-calibration@1'] }]
  const refusal = new Error('native validation sentinel; no model is fabricated by this routing test')
  route.nativeImport.mockRejectedValueOnce(refusal)
  await expect(parseN4aFile(file())).rejects.toBe(refusal)
  expect(route.nativeImport).toHaveBeenCalledWith(new Uint8Array([1]))
  expect(route.close).toHaveBeenCalledOnce()
})

it('does not borrow a calibration entrypoint feature to execute an unknown operation', async () => {
  route.manifest.entrypoints = [{ ...prediction, operation: 'future.predict' }, calibration]
  await expect(parseN4aFile(file())).rejects.toThrow(/can open the file but cannot run it/)
  expect(route.read_archive).not.toHaveBeenCalled()
  expect(route.nativeImport).not.toHaveBeenCalled()
  expect(route.close).toHaveBeenCalledOnce()
})

it('does not infer a prediction operation from a global native feature alone', async () => {
  route.manifest.required_features = [nativeFeature]
  route.manifest.entrypoints = [calibration]
  await expect(parseN4aFile(file())).rejects.toThrow(/can open the file but cannot run it/)
  expect(route.nativeImport).not.toHaveBeenCalled()
})

it('preserves the owner refusal for an unsupported selected prediction requirement', async () => {
  route.manifest.entrypoints = [{ ...prediction, required_features: ['future-native@1'] }, calibration]
  const refusal = new Error('Core: unknown required features for selected predict-external operation')
  route.nativeImport.mockRejectedValueOnce(refusal)
  await expect(parseN4aFile(file())).rejects.toBe(refusal)
  expect(route.nativeImport).toHaveBeenCalledOnce()
  expect(route.close).toHaveBeenCalledOnce()
})

it('identifies a prediction package from an earlier version before reading model state', async () => {
  route.manifest.entrypoints = [{ ...prediction, required_features: ['native-methods-package@1'] }]
  await expect(parseN4aFile(file())).rejects.toThrow(/earlier version/)
  expect(route.read_archive).not.toHaveBeenCalled()
})
