import 'nirs4all'

// Core's optional peers are typed as unknown. Web pins these six modules.
declare module 'nirs4all' {
  function load_methods_wasm(): Promise<typeof import('./wasm/methods/index.js')>
  function methods_wasm(): typeof import('./wasm/methods/index.js')
  function load_dag_ml_wasm(): Promise<typeof import('./wasm/dagml/dag_ml_wasm.js')>
  function load_dag_ml_data_wasm(): Promise<typeof import('./wasm/dagml-data/dag_ml_data_wasm.js')>
  function load_datasets_wasm(): Promise<typeof import('./wasm/datasets/nirs4all_datasets_wasm.js')>
  function load_data_io_wasm(): Promise<{
    formats: typeof import('./wasm/formats/nirs4all_formats_wasm.js')
    io: typeof import('./wasm/io/nirs4all_io_wasm.js')
  }>
}
