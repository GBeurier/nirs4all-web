// Web's own boundary around the n4m role API; the methods are stubs.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { augmentRows, rebuildRolePipeline, splitRows } from './n4m'

const stub = vi.hoisted(() => ({ augment: vi.fn(), split: vi.fn(), fromStates: vi.fn(), created: [] as { params: unknown }[] }))
vi.mock('../nirs4all-core', () => ({ methodsWasm: () => ({
  methodClass: () => class {
    params = {}
    augment = stub.augment
    split = stub.split
    constructor() { stub.created.push(this) }
  },
  RolePipeline: { fromStates: stub.fromStates },
}) }))

const X = { data: Float64Array.from([1, 2, 3, 4]), rows: 2, cols: 2 }
const Y = { data: Float64Array.from([1, 2]), rows: 2, cols: 1 }

describe('n4m role boundary', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    stub.created.length = 0
  })

  it('runs a nm-only augmentation on a nm axis and refuses every other unit', () => {
    stub.augment.mockReturnValue(X)
    const moisture = 'n4m:augmentation.environmental.moisture'
    augmentRows(moisture, {}, X, Y, { axis: [1000, 1100], axisUnit: 'nm' })
    expect(stub.augment).toHaveBeenCalledWith(X, [1000, 1100])
    expect(() => augmentRows(moisture, {}, X, Y, { axis: [10000, 9000], axisUnit: 'cm-1' })).toThrow(/needs a spectral axis in nm; the axis of this dataset is in cm-1/)
    expect(() => augmentRows(moisture, {}, X, Y, { axis: [0, 1], axisUnit: 'index' })).toThrow(/not declared in a unit/)
    augmentRows('n4m:augmentation.noise.gaussian_noise', {}, X, Y, { axis: [0, 1], axisUnit: 'index' })
    expect(stub.augment).toHaveBeenCalledTimes(2)
  })

  it('refuses a parameter the method does not have, but replays a state fitted with it', () => {
    expect(() => splitRows('n4m:splitters.kennard_stone', { retired: 1 }, X, Y.data)).toThrow(/has no parameter retired\. Remove the step and add it again/)
    expect(stub.created).toEqual([])
    const state = new Uint8Array([1])
    rebuildRolePipeline([], { type: 'n4m:models.pls.pls_regression', state: { n4me: state, containsTrainingRows: false, fitParams: { n_components: 2, retired: 1 } } })
    expect(stub.fromStates).toHaveBeenCalledWith([{ methodId: 'models.pls.pls_regression', params: { n_components: 2 } }], [state], undefined)
  })
})
