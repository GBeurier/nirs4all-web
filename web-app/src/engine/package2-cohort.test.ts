import { readPredictionFile } from '@/data/wasm-io'
import { predictionCsv } from '@/lib/prediction-csv'
import { readFileSync } from 'node:fs'
import { x as rows, expected } from '../../tests/fixtures/core-example.json'
import { describe, expect, it } from 'vitest'
import { parseN4aFile } from '@/lib/n4a'
import { isCoreModel } from './core-run'
import { MainEngine } from './main-engine'
import { load_methods_wasm } from 'nirs4all'
import type { FittedPipeline } from './types'

const TOLERANCE = 1e-10 // Core conformal-native.test.js CPU-to-WASM tolerance
const WIDTH = 7

describe('genuine Core V1 workflow cohort (Web host route)', () => {
  const flatten = (order: number[]) => Float64Array.from(order.flatMap((i) => rows[i]))
  const open = async () => {
    const loaded = await parseN4aFile(new File([new Uint8Array(readFileSync(new URL('../../tests/fixtures/core-model.n4a', import.meta.url)))], 'shared-model.n4a'))
    if (!isCoreModel(loaded.model)) throw new Error('the cohort archive was not opened as a native workflow model')
    return loaded.model
  }
  const engine = new MainEngine({ profile: 'strict-wasm' })

  it('opens through the Core container route as a native workflow of the recorded width', async () => {
    const model = await open()
    expect(model.nFeatures).toBe(WIDTH)
    expect(rows).toHaveLength(12)
    expect(rows.every((row) => row.length === WIDTH)).toBe(true)
  })

  it('predicts every recorded owner output within the Methods tolerance, without a fallback', async () => {
    const model = await open()
    const file = new File([rows.map(row => row.join(',')).join('\n') + '\n'], 'matrix.csv')
    const input = await readPredictionFile(file, WIDTH, false)
    const result = await engine.predict(model, input.X, input.nSamples, WIDTH)
    const csv = predictionCsv(result, input.nSamples, model.taskType).trimEnd().split('\r\n')
    expect(csv[0]).toMatch(/^sampleId,predicted:/)
    expect(csv.slice(1).map(line => line.split(',')[0])).toEqual(rows.map((_, i) => 'sample.' + i))
    expect(result.fallback).toBe(false)
    expect(result.engine).toBe('nirs4all-methods-wasm')
    expect(result.rows).toBe(rows.length)
    result.values.forEach((value, i) => expect(Math.abs(value - expected[i])).toBeLessThan(TOLERANCE))
  })

  it('is row-order independent: a reversed and repeated batch reproduces each row of the recorded output', async () => {
    const model = await open()
    const order = [...rows.keys()].reverse().concat([3, 3, 0])
    const result = await engine.predict(model, flatten(order), order.length, WIDTH)
    order.forEach((source, i) => expect(Math.abs(result.values[i] - expected[source])).toBeLessThan(TOLERANCE))
  })

  it('refuses a width mismatch instead of padding or truncating', async () => {
    const model = await open()
    await expect(engine.predict(model, Float64Array.from(rows[0].slice(0, WIDTH - 1)), 1, WIDTH - 1)).rejects.toThrow(/6 columns.*7/)
  })

  it('replays from raw features in Methods WASM: the stored graph owns the preprocessing and nothing is fitted', async () => {
    const model = await open()
    const record = JSON.parse(model.state.core)
    expect(record.package.template.graph.nodes.map((n: { operator: string }) => n.operator)).toEqual([
      'n4m:preprocessing.scatter.snv', 'n4m:preprocessing.derivatives.savitzky_golay', 'n4m:models.pls.pls_regression',
    ])
    const methods = await load_methods_wasm()
    await methods.loadModule()
    const module = methods.getModule() as { ccall(symbol: string, ...args: unknown[]): unknown }
    const original = module.ccall.bind(module)
    const calls = new Map<string, number>()
    module.ccall = (symbol: string, ...args: unknown[]) => {
      calls.set(symbol, (calls.get(symbol) ?? 0) + 1)
      return original(symbol, ...args)
    }
    try {
      await engine.predict(model, flatten(rows.map((_, i) => i)), rows.length, WIDTH)
    } finally {
      module.ccall = original
    }
    expect([...calls.keys()].some(name => name.includes('predict'))).toBe(true)
    expect([...calls.keys()].filter(name => name.includes('_fit'))).toEqual([])
  })

  it.each(['prediction output', 'preprocessing operator'])('refuses a changed %s in the stored graph', async field => {
    const model = await open()
    const original = model.state.core
    const core = field === 'prediction output'
      ? original.replace(JSON.stringify(JSON.parse(original).package.output_bindings), '[]')
      : original.replace('"operator":"n4m:preprocessing.scatter.snv"', '"operator":"n4m:preprocessing.scatter.msc"')
    expect(core).not.toEqual(original)
    expect(() => JSON.parse(core)).not.toThrow()
    const tampered: FittedPipeline = { ...model, state: { core } }
    await expect(engine.predict(tampered, flatten([0]), 1, WIDTH)).rejects.toThrow()
  })

  it('refuses a data length that disagrees with a large declared shape before constructing host sample IDs', async () => {
    // Core imposes no intrinsic row ceiling: only the declared shape against the supplied data decides.
    const model = await open()
    const originalArrayFrom = Array.from
    const largeRows = new Set([4097, 500_000_000])
    let prematureAllocations = 0
    Array.from = function guardedArrayFrom(arrayLike: ArrayLike<unknown> | Iterable<unknown>, ...args: unknown[]) {
      const length = !Array.isArray(arrayLike) && typeof arrayLike === 'object' && arrayLike !== null
        ? (arrayLike as ArrayLike<unknown>).length
        : undefined
      if (length !== undefined && largeRows.has(length)) {
        prematureAllocations += 1
        throw new Error('sample IDs allocated before canonical shape validation')
      }
      return Reflect.apply(originalArrayFrom, Array, [arrayLike, ...args])
    } as typeof Array.from
    try {
      for (const count of largeRows) {
        await expect(engine.predict(model, new Float64Array(0), count, WIDTH)).rejects.toThrow()
      }
      expect(prematureAllocations).toBe(0)
    } finally {
      Array.from = originalArrayFrom
    }
  })
})
