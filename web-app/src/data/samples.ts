import type { InferOptions } from '@/engine/wasm/io/types/nirs4all-io'
import type { MaterializedDataset } from '@/engine/types'

// The bundled demo datasets (real NIRS/FTIR corpora — see ./demo/SOURCES.md for
// provenance + licences). Each is shipped as-is with its own train/test split.
// The CSVs are loaded with a per-dataset dynamic import() so they CODE-SPLIT:
// only the picked dataset's spectra download (anopheles alone is ~6.8 MB), and
// they still inline into the offline single-file build.
export type SampleId = 'corn' | 'beer' | 'meat' | 'anopheles'
export interface SampleInfo {
  id: SampleId
  name: string
  task: 'regression' | 'classification'
  hint: string
}
export const SAMPLES: SampleInfo[] = [
  { id: 'corn', name: 'Corn protein', task: 'regression', hint: '80 NIR spectra · protein' },
  { id: 'beer', name: 'Beer extract', task: 'regression', hint: '60 NIR spectra · original extract' },
  { id: 'meat', name: 'Meat species', task: 'classification', hint: '60 samples · 2 FTIR scans each · 3 classes' },
  { id: 'anopheles', name: 'Anopheles oocyst', task: 'classification', hint: '333 NIR spectra · 2 classes' },
]

interface DemoMeta {
  /** display name of the dataset */
  name: string
  /** human target label (overrides the raw Y header) */
  targetName: string
  inference?: InferOptions
  /** Lazy loader for the feature, target and optional metadata tables in each partition. */
  load: () => Promise<{ name: string; text: string }[]>
}

const DEMOS: Record<SampleId, DemoMeta> = {
  corn: {
    name: 'Corn protein (NIR)',
    targetName: 'protein',
    load: async () => [
      { name: 'Xtrain.csv', text: (await import('./demo/corn/Xtrain.csv?raw')).default },
      { name: 'Ytrain.csv', text: (await import('./demo/corn/Ytrain.csv?raw')).default },
      { name: 'Xtest.csv', text: (await import('./demo/corn/Xtest.csv?raw')).default },
      { name: 'Ytest.csv', text: (await import('./demo/corn/Ytest.csv?raw')).default },
    ],
  },
  beer: {
    name: 'Beer extract (NIR)',
    targetName: 'original_extract',
    load: async () => [
      { name: 'Xtrain.csv', text: (await import('./demo/beer/Xtrain.csv?raw')).default },
      { name: 'Ytrain.csv', text: (await import('./demo/beer/Ytrain.csv?raw')).default },
      { name: 'Xtest.csv', text: (await import('./demo/beer/Xtest.csv?raw')).default },
      { name: 'Ytest.csv', text: (await import('./demo/beer/Ytest.csv?raw')).default },
    ],
  },
  meat: {
    name: 'Meat species (FTIR)',
    targetName: 'meat_species',
    // The 448 FTIR-ATR headers are wavenumbers from MIRFreshMeats.csv (see demo/SOURCES.md).
    // The same numeric range also occurs in NIR wavelength data.
    inference: { file_params: {
      'Xtrain.csv': { header_unit: 'cm-1' },
      'Xtest.csv': { header_unit: 'cm-1' },
    } },
    load: async () => [
      { name: 'Xtrain.csv', text: (await import('./demo/meat/Xtrain.csv?raw')).default },
      { name: 'Ytrain.csv', text: (await import('./demo/meat/Ytrain.csv?raw')).default },
      { name: 'Xtest.csv', text: (await import('./demo/meat/Xtest.csv?raw')).default },
      { name: 'Ytest.csv', text: (await import('./demo/meat/Ytest.csv?raw')).default },
      { name: 'Mtrain.csv', text: (await import('./demo/meat/Mtrain.csv?raw')).default },
      { name: 'Mtest.csv', text: (await import('./demo/meat/Mtest.csv?raw')).default },
    ],
  },
  anopheles: {
    name: 'Anopheles oocyst (NIR)',
    targetName: 'oocyst',
    load: async () => [
      { name: 'Xtrain.csv', text: (await import('./demo/anopheles/Xtrain.csv?raw')).default },
      { name: 'Ytrain.csv', text: (await import('./demo/anopheles/Ytrain.csv?raw')).default },
      { name: 'Xtest.csv', text: (await import('./demo/anopheles/Xtest.csv?raw')).default },
      { name: 'Ytest.csv', text: (await import('./demo/anopheles/Ytest.csv?raw')).default },
    ],
  },
}

/** The bundled sample, assembled by nirs4all-io (Formats + IO WASM) from its shipped CSV bytes. */
export async function loadSampleDataset(id: SampleId = 'corn'): Promise<MaterializedDataset> {
  const meta = DEMOS[id]
  const encoder = new TextEncoder()
  const files = (await meta.load()).map((f) => ({ name: f.name, bytes: encoder.encode(f.text) }))
  const { ingestFiles } = await import('./wasm-io')
  const { dataset } = await ingestFiles(files, meta.name, {}, meta.inference)
  // The sample display name overrides the raw target header.
  const { renameTarget } = await import('./targets')
  return renameTarget(dataset, meta.targetName)
}
