// Run from web-app with Node 22. All data are synthetic.
// Each spectrum is an offset plus a signed multiple of one shape.
// SNV removes the offset and magnitude. The linear smoothing stage
// preserves opposite signs. One PLS component separates the two points,
// so their predictions are exactly 5 + 2 * sign in real arithmetic.
import { writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { run, operator, use_wasm, export as exportModel } from 'nirs4all'
import * as methods from '../../src/engine/wasm/methods/index.js'

use_wasm({ methods })
const spectra = Array.from({ length: 24 }, (_, i) =>
  [1, 3, 5, 6, 3, 2, 1].map(x => 100 + i + (i % 2 ? -1 : 1) * (i + 1) * x))
const target = spectra.map((_, i) => i % 2 ? 3 : 7)
const model = await run([
  { split: 'kfold', params: { n_splits: 3, shuffle: true, random_state: 7 } },
  operator('n4m:preprocessing.scatter.snv'),
  operator('n4m:preprocessing.derivatives.savitzky_golay', { window_length: 5, polyorder: 2, deriv: 0, mode: 'interp' }),
  { model: operator('n4m:models.pls.pls_regression', { n_components: 1 }) },
], { X: spectra.slice(0, 12), y: target.slice(0, 12), task_type: 'regression', target_names: ['y'] }, { random_state: 7 })
const bytes = await exportModel(model)
writeFileSync(new URL('core-model.n4a', import.meta.url), bytes)
writeFileSync(new URL('core-example.json', import.meta.url), JSON.stringify({
  sha256: createHash('sha256').update(bytes).digest('hex'),
  x: spectra.slice(12), expected: target.slice(12),
}, null, 2) + '\n')
