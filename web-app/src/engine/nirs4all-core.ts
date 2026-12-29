import type { ExecutionProfiles as CoreExecutionProfileDefinitions } from 'nirs4all'
import * as core from 'nirs4all'
import {
  CORE_EXECUTION_PROFILES_JSON,
  CORE_EXECUTION_PROFILES_SHA256,
  CORE_EXECUTION_PROFILES_SOURCE,
} from './core-execution-profiles.generated'

export {
  create_dag_ml_model_manifest,
  create_dag_ml_node_result,
  inspect_methods_archive_v2_predictors,
  load_pipeline_definition,
  open_n4a_container,
  portable_class_names,
  replay_methods_archive_v2,
  upstreams,
  write_n4a_container,
} from 'nirs4all'

export type MethodsWasmMod = typeof import('./wasm/methods/index.js')
export type DagMlMod = typeof import('./wasm/dagml/dag_ml_wasm.js')
export type DagMlDataMod = typeof import('./wasm/dagml-data/dag_ml_data_wasm.js')
export type DatasetsMod = typeof import('./wasm/datasets/nirs4all_datasets_wasm.js')
export type FormatsMod = typeof import('./wasm/formats/nirs4all_formats_wasm.js')
export type IoMod = typeof import('./wasm/io/nirs4all_io_wasm.js')
export type {
  ArchiveV2ReplayDataset,
  ArchiveV2ReplayResult,
  NativePredictorDescriptorV1,
} from 'nirs4all'

export const load_archive_v2_native = core.load_archive_v2_native as () => Promise<unknown>
export const load_methods_wasm = core.load_methods_wasm as () => Promise<MethodsWasmMod>
export const methods_wasm = core.methods_wasm as () => MethodsWasmMod
export const load_dag_ml_wasm = core.load_dag_ml_wasm as () => Promise<DagMlMod>
export const load_dag_ml_data_wasm = core.load_dag_ml_data_wasm as () => Promise<DagMlDataMod>
export const load_datasets_wasm = core.load_datasets_wasm as () => Promise<DatasetsMod>
export const load_data_io_wasm = core.load_data_io_wasm as () => Promise<{ formats: FormatsMod; io: IoMod }>

export type {
  RuntimeSurface as CoreRuntimeSurface,
  ProfileOperation as CoreProfileOperation,
  ProfileEntrypoint as CoreProfileEntrypoint,
  ProfileOperationEntry as CoreProfileOperationEntry,
  ExecutionProfile as CoreExecutionProfileDefinition,
  ExecutionProfiles as CoreExecutionProfileDefinitions,
} from 'nirs4all'

/**
 * Native execution-profile DEFINITIONS generated from the nirs4all-core owner registry.
 * This is metadata only: it does not certify what the pinned numerical shim in
 * `vendor/nirs4all` exports or can run. Each call returns an independent copy.
 */
export function coreExecutionProfileDefinitions(): CoreExecutionProfileDefinitions {
  return JSON.parse(CORE_EXECUTION_PROFILES_JSON) as CoreExecutionProfileDefinitions
}
export const coreExecutionProfileDefinitionsSha256: string = CORE_EXECUTION_PROFILES_SHA256
export const coreExecutionProfileDefinitionsSource: string = CORE_EXECUTION_PROFILES_SOURCE
