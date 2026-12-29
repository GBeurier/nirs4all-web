import type { Mat } from '../algo/linalg'
import { methods_wasm } from '../nirs4all-core'
import { checkStatus } from '../wasm/methods/ffi.js'
import type { FittedTransformer } from './preproc'

export type PlsSvdState = { plsSvd: Uint8Array }
type Training = { X: Mat; Y: Mat; components: number }

// Methods exposes PLS-SVD through the model ABI only. Keep the projection as
// N4MM and request scores from libn4m for both training and prediction rows.
export function plsSvd(input: Training | PlsSvdState): FittedTransformer {
  const { getModule, Context, Config, Algorithm, Solver, Deflation, makeMatrixView, readArrayView } = methods_wasm()
  const wasm = getModule()
  function allocate(bytes: number) {
    const ptr = wasm._malloc(bytes)
    if (!ptr) throw new Error('PLS-SVD could not allocate WASM memory.')
    return ptr
  }
  const ctx = Context.create()
  let out = 0 // WASM32 pointer or size_t
  const read = () => wasm.getValue(out, 'i32')
  function call(name: string, ...args: number[]) {
    checkStatus(wasm.ccall<number>(name, 'number', args.map(() => 'number'), args), ctx.handle)
  }
  let model = 0
  function free() {
    if (model) wasm.ccall('n4m_model_destroy', null, ['number'], [model])
    wasm._free(out)
    ctx.destroy()
  }
  function apply(X: Mat): Mat {
    const x = makeMatrixView(X.data, X.rows, X.cols)
    try {
      call('n4m_model_transform_alloc', ctx.handle, model, x.viewPtr, out)
      const scores = read()
      try {
        return readArrayView(scores)
      } finally {
        wasm.ccall('n4m_array_free', null, ['number'], [scores])
      }
    } finally {
      x.free()
    }
  }
  try {
    out = allocate(4)
    if ('plsSvd' in input) {
      const bytes = input.plsSvd
      if (!(bytes instanceof Uint8Array) || methods_wasm().inspectN4mm(bytes).algorithm !== Algorithm.PLS_SVD) {
        throw new Error('Expected a fitted PLS-SVD transform.')
      }
      const ptr = allocate(bytes.length)
      try {
        wasm.HEAPU8.set(bytes, ptr)
        call('n4m_model_import_from_buffer', ctx.handle, ptr, bytes.length, out)
        model = read()
      } finally {
        wasm._free(ptr)
      }
      return { apply, free, state: input, containsTrainingRows: false }
    }

    const { X, Y, components } = input
    const config = Config.create()
    let x, y
    try {
      x = makeMatrixView(X.data, X.rows, X.cols)
      y = makeMatrixView(Y.data, Y.rows, Y.cols)
      config.setAlgorithm(Algorithm.PLS_SVD)
      config.setSolver(Solver.SVD)
      config.setDeflation(Deflation.CANONICAL)
      config.setNComponents(Math.min(components, X.rows - 1, X.cols, Y.cols))
      config.setStoreScores(false)
      call('n4m_model_fit', ctx.handle, config.handle, x.viewPtr, y.viewPtr, out)
      model = read()
    } finally {
      x?.free()
      y?.free()
      config.destroy()
    }
    call('n4m_model_export_size', model, out)
    const size = read()
    const ptr = allocate(size)
    try {
      call('n4m_model_export_to_buffer', model, ptr, size, out)
      return { apply, free, state: { plsSvd: wasm.HEAPU8.slice(ptr, ptr + read()) }, containsTrainingRows: false }
    } finally {
      wasm._free(ptr)
    }
  } catch (error) {
    free()
    throw error
  }
}
