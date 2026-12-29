import { describe, expect, it } from 'vitest'
import { defaultParams } from '@/catalog/nodes'
import { loadSampleDataset } from '@/data/samples'
import { loadLibn4mBackend } from './backends'
import { trainAndPredict } from './orchestrate'

describe('catalog model defaults against staged WASM', () => {
  it.each(['corn', 'beer'] as const)('fits the previously failing regression models on %s', async (sample) => {
    const ds = await loadSampleDataset(sample)
    const backend = await loadLibn4mBackend()
    const train = ds.partitions.flatMap((part, i) => part === 'train' ? [i] : [])
    const test = ds.partitions.flatMap((part, i) => part === 'test' ? [i] : [])
    for (const type of ['n4m:models.pls.pls_canonical', 'n4m:models.regularized.ridge_pls']) {
      const params = defaultParams(type)
      const result = trainAndPredict(ds, {
        name: type, steps: [], model: { id: 'model', type, params },
      }, backend, train, test)
      expect(result.pred.rows).toBe(test.length)
      expect(result.pred.cols).toBe(1)
      expect(Array.from(result.pred.data).every(Number.isFinite)).toBe(true)
      expect(new Set(result.pred.data).size).toBeGreaterThan(1)
    }
  })

  it('preserves native parameter validation instead of changing the requested Ridge PLS fit', async () => {
    const ds = await loadSampleDataset('corn')
    const backend = await loadLibn4mBackend()
    const train = ds.partitions.flatMap((part, i) => part === 'train' ? [i] : [])
    expect(() => trainAndPredict(ds, {
      name: 'invalid regularization', steps: [],
      model: { id: 'model', type: 'n4m:models.regularized.ridge_pls', params: { n_components: 10, ridge_lambda: -1 } },
    }, backend, train, [0])).toThrow(/invalid value for parameter 'ridge_lambda'/)
  })

  it('fits ECR after the classification preset’s SNV and second derivative', async () => {
    const ds = await loadSampleDataset('meat')
    const backend = await loadLibn4mBackend()
    const train = ds.partitions.flatMap((part, i) => part === 'train' ? [i] : [])
    const test = ds.partitions.flatMap((part, i) => part === 'test' ? [i] : [])
    const result = trainAndPredict(ds, {
      name: 'ECR classification',
      steps: [
        { id: 'snv', type: 'n4m:preprocessing.scatter.snv', params: {} },
        { id: 'sg', type: 'n4m:preprocessing.derivatives.savitzky_golay', params: { window_length: 17, polyorder: 2, deriv: 2 } },
      ],
      model: { id: 'model', type: 'n4m:models.specialized.ecr', params: defaultParams('n4m:models.specialized.ecr') },
    }, backend, train, test)
    expect(result.pred.rows).toBe(test.length)
    expect(result.pred.cols).toBe(3)
    expect(Array.from(result.pred.data).every(Number.isFinite)).toBe(true)
  })
})
