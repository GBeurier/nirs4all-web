import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { sha256, x } from '../../tests/fixtures/core-example.json'
import { expect, it, vi } from 'vitest'
import { isCoreModel } from '@/engine/core-run'
import { MainEngine } from '@/engine/main-engine'
import { load_methods_wasm, open_n4a_container, predict_n4a_native, type Answer } from 'nirs4all'
import { parseN4aFile } from './n4a'

it('imports the genuine entrypoint-feature workflow without fitting', async () => {
  const bytes = new Uint8Array(readFileSync(new URL('../../tests/fixtures/core-model.n4a', import.meta.url)))
  expect(createHash('sha256').update(bytes).digest('hex')).toBe(sha256)
  const container = await open_n4a_container(bytes)
  try {
    const manifest = JSON.parse(new TextDecoder().decode(container.manifest_bytes()))
    expect(manifest.required_features).toEqual([])
    expect(manifest.entrypoints).toEqual(expect.arrayContaining([
      expect.objectContaining({ owner: 'dag-ml', operation: 'predict-external', root_artifact: 'model', required_features: ['native-workflow@1'] }),
      expect.objectContaining({ owner: 'dag-ml', operation: 'calibrate-external' }),
    ]))
  } finally {
    container.close()
  }
  for (const entrypoint of ['missing-entrypoint', 'calibrate-external']) {
    await expect(predict_n4a_native(bytes, { entrypoint, source_id: 'spectra' })).rejects.toThrow(/entrypoint|operation/i)
  }
  const methods = await load_methods_wasm()
  await methods.loadModule()
  const module = methods.getModule() as { ccall(symbol: string, ...args: unknown[]): unknown }
  const calls = vi.spyOn(module, 'ccall')
  try {
    const loaded = await parseN4aFile(new File([bytes], 'qualified-container.bin'))
    if (!isCoreModel(loaded.model)) throw Error('Expected Core workflow')
    const original = loaded.model.state.core
    const pkg = JSON.parse(original).package
    expect(pkg.schema_version).toBe(2)
    const refit = pkg.training_influence.entries.find((r: Answer) => r.kind === 'model_fit' && r.scope_id === 'refit:full')
    expect(refit.physical_sample_ids).toHaveLength(12)
    const { artifact } = pkg.execution_bundle.refit_artifacts.find((r: Answer) => r.controller_id === 'controller:n4m.regressor')
    expect(artifact).toMatchObject({
      abi_major: 2, abi_min_minor: 13,
      native_estimator_descriptor: { owner_controller: 'controller:n4m.regressor', format: 'N4ME', schema_version: 1,
        method_id: 'models.pls.pls_regression', capabilities: expect.arrayContaining(['predict']) },
    })
    expect(loaded.model.state).toMatchObject({ targetNames: ['y'] })
    const engine = new MainEngine()
    const descriptor = artifact.native_estimator_descriptor
    for (const patch of [
      { abi_major: 99 },
      { native_estimator_descriptor: { ...descriptor, capabilities: ['transform'] } },
      { native_estimator_descriptor: { ...descriptor, schema_version: 99 } },
      { native_estimator_descriptor: null },
    ]) {
      const core = original.replace(JSON.stringify(artifact), JSON.stringify({ ...artifact, ...patch }))
      expect(core).not.toEqual(original)
      await expect(engine.predict({ ...loaded.model, state: { core } }, Float64Array.from(x[0]), 1, 7)).rejects.toThrow()
    }
    expect(loaded.model.nFeatures).toBe(7)
    expect(loaded.targetName).toBe('y')
    expect(loaded.model.dsl.steps.map(s => s.type)).toEqual(['n4m:preprocessing.scatter.snv', 'n4m:preprocessing.derivatives.savitzky_golay'])
    expect(loaded.model.dsl.model?.params.n_components).toBe(1)
    expect(calls.mock.calls.some(([symbol]) => symbol === 'n4m_estimators_pls_fit' || symbol === 'n4m_wasm_pls_fit')).toBe(false)
  } finally {
    calls.mockRestore()
  }
})
