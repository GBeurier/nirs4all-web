import { type Augmenter, type Classifier, type FitInputs, type Fold, type InvertibleTransformer, NativeEstimator, NativeProcedure, type ProbabilisticClassifier, type Procedure, type ProcedureOutput, type Regressor, type SampleFilter, type Selector, type Splitter, type TargetMixingAugmenter, type TargetMixingResult, type Transformer } from "./estimatorRoles.js";
import type { Matrix } from "./types.js";
/** Parameters of AOMFixedCandidate; unset values take the native defaults. */
export interface AOMFixedCandidateParams {
    /** Required. */
    op_kinds?: number[];
    /** Required. */
    param_offsets?: number[];
    /** Default []. */
    chain_params?: number[];
    /** Default "ridge". */
    head?: "ridge" | "pls";
    /** Default 0.1. */
    param?: number;
    /** Default true. */
    center_x?: boolean;
    /** Default true. */
    scale_x?: boolean;
    /** Default true. */
    center_y?: boolean;
    /** Default true. */
    scale_y?: boolean;
    /** Default "auto". */
    moment_policy?: "auto" | "materialized" | "force";
}
/** Native `aom_pop.aom_chain_fixed_fit` (regressor). */
export declare class AOMFixedCandidate extends NativeEstimator implements Regressor {
    readonly methodId = "aom_pop.aom_chain_fixed_fit";
    readonly paramTypes: {
        readonly op_kinds: "int_array";
        readonly param_offsets: "int_array";
        readonly chain_params: "double_array";
        readonly head: "enum";
        readonly param: "double";
        readonly center_x: "bool";
        readonly scale_x: "bool";
        readonly center_y: "bool";
        readonly scale_y: "bool";
        readonly moment_policy: "enum";
    };
    constructor(params?: AOMFixedCandidateParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of AOMChainRidgePLS; unset values take the native defaults. */
export interface AOMChainRidgePLSParams {
    /** Default [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 13, 15]. */
    chain_offsets?: number[];
    /** Default [0, 7, 7, 8, 8, 9, 9, 10, 15, 7, 9, 7, 10, 8, 15]. */
    op_kinds?: number[];
    /** Default [0, 0, 1, 2, 4, 6, 9, 12, 15, 16, 17, 20, 21, 24, 26, 27]. */
    param_offsets?: number[];
    /** Default [1, 2, 5, 2, 7, 2, 7, 2, 1, 11, 2, 2, 5, 5, 1, 1, 1, 7, 2, 1, 1, 5, 5, 1, 5, 2, 1]. */
    chain_params?: number[];
    /** Default [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]. */
    pls_components?: number[];
    /** Default [0, 0.1, 1, 10]. */
    ridge_lambdas?: number[];
    /** Default 5. */
    cv?: number;
    /** Default true. */
    center_x?: boolean;
    /** Default true. */
    center_y?: boolean;
    /** Default "grid". */
    policy?: "grid" | "single" | "hard" | "soft";
    /** Default 0. */
    screen_rank?: number;
    /** Default 0. */
    screen_top_k?: number;
    /** Default 0. */
    component_shrinkage_gamma?: number;
    /** Default 0. */
    early_stop_patience?: number;
    /** Default 0. */
    max_mixture_size?: number;
    /** Default 0. */
    rho?: number;
    /** Default 200. */
    cd_iters?: number;
}
/** Native `aom_pop.aom_chain_ridge_pls` (regressor). */
export declare class AOMChainRidgePLS extends NativeEstimator implements Regressor {
    readonly methodId = "aom_pop.aom_chain_ridge_pls";
    readonly paramTypes: {
        readonly chain_offsets: "int_array";
        readonly op_kinds: "int_array";
        readonly param_offsets: "int_array";
        readonly chain_params: "double_array";
        readonly pls_components: "int_array";
        readonly ridge_lambdas: "double_array";
        readonly cv: "int";
        readonly center_x: "bool";
        readonly center_y: "bool";
        readonly policy: "enum";
        readonly screen_rank: "int";
        readonly screen_top_k: "int";
        readonly component_shrinkage_gamma: "double";
        readonly early_stop_patience: "int";
        readonly max_mixture_size: "int";
        readonly rho: "double";
        readonly cd_iters: "int";
    };
    constructor(params?: AOMChainRidgePLSParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of AomChainScores; unset values take the native defaults. */
export interface AomChainScoresParams {
    /** Required. */
    chain_offsets?: number[];
    /** Required. */
    op_kinds?: number[];
    /** Required. */
    param_offsets?: number[];
    /** Default []. */
    chain_params?: number[];
    /** Default 5. */
    cv?: number;
    /** Default [0.01, 0.1, 1, 10]. */
    ridge_lambdas?: number[];
    /** Default []. */
    pls_components?: number[];
    /** Default "ridge". */
    heads?: "ridge" | "pls" | "ridge_pls";
    /** Default true. */
    center_x?: boolean;
    /** Default true. */
    scale_x?: boolean;
    /** Default true. */
    center_y?: boolean;
    /** Default true. */
    scale_y?: boolean;
    /** Default "auto". */
    moment_policy?: "auto" | "materialized" | "force";
    /** Default "cv". */
    pls_score_mode?: "cv" | "gcv_proxy";
}
/** Native `aom_pop.aom_chain_scores` (generic). Required inputs: y, fold_ids. */
export declare class AomChainScores extends NativeProcedure implements Procedure {
    readonly methodId = "aom_pop.aom_chain_scores";
    readonly paramTypes: {
        readonly chain_offsets: "int_array";
        readonly op_kinds: "int_array";
        readonly param_offsets: "int_array";
        readonly chain_params: "double_array";
        readonly cv: "int";
        readonly ridge_lambdas: "double_array";
        readonly pls_components: "int_array";
        readonly heads: "enum";
        readonly center_x: "bool";
        readonly scale_x: "bool";
        readonly center_y: "bool";
        readonly scale_y: "bool";
        readonly moment_policy: "enum";
        readonly pls_score_mode: "enum";
    };
    constructor(params?: AomChainScoresParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of AomChainScreenRefit; unset values take the native defaults. */
export interface AomChainScreenRefitParams {
    /** Required. */
    chain_offsets?: number[];
    /** Required. */
    op_kinds?: number[];
    /** Required. */
    param_offsets?: number[];
    /** Default []. */
    chain_params?: number[];
    /** Default 5. */
    cv?: number;
    /** Default [0.01, 0.1, 1, 10]. */
    ridge_lambdas?: number[];
    /** Default []. */
    pls_components?: number[];
    /** Default "ridge". */
    heads?: "ridge" | "pls" | "ridge_pls";
    /** Default true. */
    center_x?: boolean;
    /** Default true. */
    scale_x?: boolean;
    /** Default true. */
    center_y?: boolean;
    /** Default true. */
    scale_y?: boolean;
    /** Default "auto". */
    moment_policy?: "auto" | "materialized" | "force";
    /** Default "cv". */
    pls_score_mode?: "cv" | "gcv_proxy";
    /** Default 50. */
    top_k?: number;
    /** Default 0. */
    refit_top_k?: number;
    /** Default 0. */
    refit_per_head_top_k?: number;
    /** Default 0. */
    final_rank?: number;
    /** Default 4096. */
    chain_chunk_size?: number;
    /** Default true. */
    split_head_scoring?: boolean;
    /** Default "auto". */
    refit_execution?: "auto" | "batched_score" | "union_batched_score" | "grouped_score" | "individual";
    /** Default 1. */
    refit_auto_max_extra_fraction?: number;
    /** Default "inherit". */
    refit_moment_policy?: "inherit" | "auto" | "materialized" | "force";
    /** Default "inherit". */
    final_moment_policy?: "inherit" | "auto" | "materialized" | "force";
    /** Default false. */
    cuda_pls_parallel_folds?: boolean;
    /** Default false. */
    cuda_pls_many_batched?: boolean;
    /** Default 1024. */
    cuda_pls_min_device_features?: number;
}
/** Native `aom_pop.aom_chain_screen_refit` (regressor). */
export declare class AomChainScreenRefit extends NativeEstimator implements Regressor {
    readonly methodId = "aom_pop.aom_chain_screen_refit";
    readonly paramTypes: {
        readonly chain_offsets: "int_array";
        readonly op_kinds: "int_array";
        readonly param_offsets: "int_array";
        readonly chain_params: "double_array";
        readonly cv: "int";
        readonly ridge_lambdas: "double_array";
        readonly pls_components: "int_array";
        readonly heads: "enum";
        readonly center_x: "bool";
        readonly scale_x: "bool";
        readonly center_y: "bool";
        readonly scale_y: "bool";
        readonly moment_policy: "enum";
        readonly pls_score_mode: "enum";
        readonly top_k: "int";
        readonly refit_top_k: "int";
        readonly refit_per_head_top_k: "int";
        readonly final_rank: "int";
        readonly chain_chunk_size: "int";
        readonly split_head_scoring: "bool";
        readonly refit_execution: "enum";
        readonly refit_auto_max_extra_fraction: "double";
        readonly refit_moment_policy: "enum";
        readonly final_moment_policy: "enum";
        readonly cuda_pls_parallel_folds: "bool";
        readonly cuda_pls_many_batched: "bool";
        readonly cuda_pls_min_device_features: "int";
    };
    constructor(params?: AomChainScreenRefitParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of AOMChainSweep; unset values take the native defaults. */
export interface AOMChainSweepParams {
    /** Required. */
    chain_offsets?: number[];
    /** Required. */
    op_kinds?: number[];
    /** Required. */
    param_offsets?: number[];
    /** Default []. */
    chain_params?: number[];
    /** Default 5. */
    cv?: number;
    /** Default [0.01, 0.1, 1, 10]. */
    ridge_lambdas?: number[];
    /** Default []. */
    pls_components?: number[];
    /** Default "ridge". */
    heads?: "ridge" | "pls" | "ridge_pls";
    /** Default true. */
    center_x?: boolean;
    /** Default true. */
    scale_x?: boolean;
    /** Default true. */
    center_y?: boolean;
    /** Default true. */
    scale_y?: boolean;
    /** Default "auto". */
    moment_policy?: "auto" | "materialized" | "force";
}
/** Native `aom_pop.aom_chain_sweep` (regressor). */
export declare class AOMChainSweep extends NativeEstimator implements Regressor {
    readonly methodId = "aom_pop.aom_chain_sweep";
    readonly paramTypes: {
        readonly chain_offsets: "int_array";
        readonly op_kinds: "int_array";
        readonly param_offsets: "int_array";
        readonly chain_params: "double_array";
        readonly cv: "int";
        readonly ridge_lambdas: "double_array";
        readonly pls_components: "int_array";
        readonly heads: "enum";
        readonly center_x: "bool";
        readonly scale_x: "bool";
        readonly center_y: "bool";
        readonly scale_y: "bool";
        readonly moment_policy: "enum";
    };
    constructor(params?: AOMChainSweepParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of AOMPLS; unset values take the native defaults. */
export interface AOMPLSParams {
    /** Default 15. */
    max_components?: number;
    /** Default [0, 8, 8, 9, 9, 9, 7, 7, 15]. */
    op_kinds?: number[];
    /** Default [0, 0, 2, 4, 7, 10, 13, 14, 15, 16]. */
    param_offsets?: number[];
    /** Default [11, 2, 21, 3, 11, 2, 1, 21, 3, 1, 11, 2, 2, 1, 2, 1]. */
    op_params?: number[];
    /** Default 5. */
    cv?: number;
    /** Default true. */
    center_x?: boolean;
    /** Default true. */
    center_y?: boolean;
}
/** Native `aom_pop.aom_pls` (regressor). */
export declare class AOMPLS extends NativeEstimator implements Regressor {
    readonly methodId = "aom_pop.aom_pls";
    readonly paramTypes: {
        readonly max_components: "int";
        readonly op_kinds: "int_array";
        readonly param_offsets: "int_array";
        readonly op_params: "double_array";
        readonly cv: "int";
        readonly center_x: "bool";
        readonly center_y: "bool";
    };
    constructor(params?: AOMPLSParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of AOMPLSDA; unset values take the native defaults. */
export interface AOMPLSDAParams {
    /** Default "global". */
    selection?: "global" | "per_component";
    /** Default 0. */
    n_components?: number;
    /** Default 15. */
    max_components?: number;
    /** Default [0, 8, 8, 9, 9, 9, 7, 7, 15]. */
    op_kinds?: number[];
    /** Default [0, 0, 2, 4, 7, 10, 13, 14, 15, 16]. */
    param_offsets?: number[];
    /** Default [11, 2, 21, 3, 11, 2, 1, 21, 3, 1, 11, 2, 2, 1, 2, 1]. */
    op_params?: number[];
    /** Default 5. */
    cv?: number;
    /** Default 1. */
    C?: number;
    /** Default 500. */
    max_iter?: number;
}
/** Native `aom_pop.aom_pls_da` (classifier). Required fit inputs: labels. */
export declare class AOMPLSDA extends NativeEstimator implements ProbabilisticClassifier {
    readonly methodId = "aom_pop.aom_pls_da";
    readonly paramTypes: {
        readonly selection: "enum";
        readonly n_components: "int";
        readonly max_components: "int";
        readonly op_kinds: "int_array";
        readonly param_offsets: "int_array";
        readonly op_params: "double_array";
        readonly cv: "int";
        readonly C: "double";
        readonly max_iter: "int";
    };
    protected readonly labelTarget = true;
    constructor(params?: AOMPLSDAParams);
    decisionFunction(X: Matrix): Matrix;
    predictLabels(X: Matrix): number[];
    classes(): number[];
    predictProba(X: Matrix): Matrix;
}
/** Parameters of AOMPLSSuperblock; unset values take the native defaults. */
export interface AOMPLSSuperblockParams {
    /** Default [0, 7, 7, 8, 8, 9, 9, 10, 15]. */
    op_kinds?: number[];
    /** Default [0, 0, 1, 2, 4, 6, 9, 12, 15, 16]. */
    param_offsets?: number[];
    /** Default [1, 2, 5, 2, 7, 2, 7, 2, 1, 11, 2, 2, 5, 5, 1, 1]. */
    op_params?: number[];
    /** Default [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]. */
    pls_components?: number[];
    /** Default 5. */
    cv?: number;
    /** Default "rms". */
    block_scaling?: "rms" | "none";
    /** Default true. */
    center_x?: boolean;
    /** Default true. */
    center_y?: boolean;
}
/** Native `aom_pop.aom_pls_superblock` (regressor). */
export declare class AOMPLSSuperblock extends NativeEstimator implements Regressor {
    readonly methodId = "aom_pop.aom_pls_superblock";
    readonly paramTypes: {
        readonly op_kinds: "int_array";
        readonly param_offsets: "int_array";
        readonly op_params: "double_array";
        readonly pls_components: "int_array";
        readonly cv: "int";
        readonly block_scaling: "enum";
        readonly center_x: "bool";
        readonly center_y: "bool";
    };
    constructor(params?: AOMPLSSuperblockParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of AOMPreprocessing; unset values take the native defaults. */
export interface AOMPreprocessingParams {
    /** Default [0, 7, 7, 8, 8, 9, 9, 10, 15]. */
    op_kinds?: number[];
    /** Default [0, 0, 1, 2, 4, 6, 9, 12, 15, 16]. */
    param_offsets?: number[];
    /** Default [1, 2, 5, 2, 7, 2, 7, 2, 1, 11, 2, 2, 5, 5, 1, 1]. */
    op_params?: number[];
    /** Default "soft". */
    gating_mode?: "hard" | "soft" | "compose";
    /** Default []. */
    input_matrix?: number[];
    /** Default 0. */
    fixed_shift?: number;
}
/** Native `aom_pop.aom_preprocessing` (transformer). */
export declare class AOMPreprocessing extends NativeEstimator implements Transformer {
    readonly methodId = "aom_pop.aom_preprocessing";
    readonly paramTypes: {
        readonly op_kinds: "int_array";
        readonly param_offsets: "int_array";
        readonly op_params: "double_array";
        readonly gating_mode: "enum";
        readonly input_matrix: "double_array";
        readonly fixed_shift: "int";
    };
    constructor(params?: AOMPreprocessingParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of AOMRidgeClassifier; unset values take the native defaults. */
export interface AOMRidgeClassifierParams {
    /** Default [0, 8, 8, 9, 9, 9, 7, 7, 15]. */
    op_kinds?: number[];
    /** Default [0, 0, 2, 4, 7, 10, 13, 14, 15, 16]. */
    param_offsets?: number[];
    /** Default [11, 2, 21, 3, 11, 2, 1, 21, 3, 1, 11, 2, 2, 1, 2, 1]. */
    op_params?: number[];
    /** Default -6. */
    alpha_grid_low?: number;
    /** Default 6. */
    alpha_grid_high?: number;
    /** Default 50. */
    alpha_grid_size?: number;
    /** Default 5. */
    cv?: number;
    /** Default 1. */
    C?: number;
    /** Default 500. */
    max_iter?: number;
}
/** Native `aom_pop.aom_ridge_classifier` (classifier). Required fit inputs: labels. */
export declare class AOMRidgeClassifier extends NativeEstimator implements ProbabilisticClassifier {
    readonly methodId = "aom_pop.aom_ridge_classifier";
    readonly paramTypes: {
        readonly op_kinds: "int_array";
        readonly param_offsets: "int_array";
        readonly op_params: "double_array";
        readonly alpha_grid_low: "double";
        readonly alpha_grid_high: "double";
        readonly alpha_grid_size: "int";
        readonly cv: "int";
        readonly C: "double";
        readonly max_iter: "int";
    };
    protected readonly labelTarget = true;
    constructor(params?: AOMRidgeClassifierParams);
    decisionFunction(X: Matrix): Matrix;
    predictLabels(X: Matrix): number[];
    classes(): number[];
    predictProba(X: Matrix): Matrix;
}
/** Parameters of AOMRidgePLSSuperblock; unset values take the native defaults. */
export interface AOMRidgePLSSuperblockParams {
    /** Default [0, 7, 7, 8, 8, 9, 9, 10, 15]. */
    op_kinds?: number[];
    /** Default [0, 0, 1, 2, 4, 6, 9, 12, 15, 16]. */
    param_offsets?: number[];
    /** Default [1, 2, 5, 2, 7, 2, 7, 2, 1, 11, 2, 2, 5, 5, 1, 1]. */
    op_params?: number[];
    /** Default [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]. */
    pls_components?: number[];
    /** Default [0, 0.1, 1, 10]. */
    ridge_lambdas?: number[];
    /** Default 5. */
    cv?: number;
    /** Default "rms". */
    block_scaling?: "rms" | "none";
    /** Default true. */
    center_x?: boolean;
    /** Default "augmented". */
    ridge_space?: "augmented" | "scores";
    /** Default "absolute". */
    ridge_alpha_mode?: "absolute" | "relative_to_score_variance";
    /** Default 0. */
    per_component_penalty?: number;
}
/** Native `aom_pop.aom_ridge_pls_superblock` (regressor). */
export declare class AOMRidgePLSSuperblock extends NativeEstimator implements Regressor {
    readonly methodId = "aom_pop.aom_ridge_pls_superblock";
    readonly paramTypes: {
        readonly op_kinds: "int_array";
        readonly param_offsets: "int_array";
        readonly op_params: "double_array";
        readonly pls_components: "int_array";
        readonly ridge_lambdas: "double_array";
        readonly cv: "int";
        readonly block_scaling: "enum";
        readonly center_x: "bool";
        readonly ridge_space: "enum";
        readonly ridge_alpha_mode: "enum";
        readonly per_component_penalty: "double";
    };
    constructor(params?: AOMRidgePLSSuperblockParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of AomStagedChainCampaign; unset values take the native defaults. */
export interface AomStagedChainCampaignParams {
    /** Required. */
    chain_offsets?: number[];
    /** Required. */
    op_kinds?: number[];
    /** Required. */
    param_offsets?: number[];
    /** Default []. */
    chain_params?: number[];
    /** Default 5. */
    cv?: number;
    /** Default [0.01, 0.1, 1, 10]. */
    ridge_lambdas?: number[];
    /** Default []. */
    pls_components?: number[];
    /** Default "ridge". */
    heads?: "ridge" | "pls" | "ridge_pls";
    /** Default true. */
    center_x?: boolean;
    /** Default true. */
    scale_x?: boolean;
    /** Default true. */
    center_y?: boolean;
    /** Default true. */
    scale_y?: boolean;
    /** Default "auto". */
    moment_policy?: "auto" | "materialized" | "force";
    /** Required. */
    stage_offsets?: number[];
    /** Default "cv". */
    pls_score_mode?: "cv" | "gcv_proxy";
    /** Default 50. */
    top_k?: number;
    /** Default 0. */
    refit_top_k?: number;
    /** Default 10. */
    refit_per_head_top_k?: number;
    /** Default 0. */
    final_rank?: number;
    /** Default 4096. */
    chain_chunk_size?: number;
    /** Default true. */
    split_head_scoring?: boolean;
    /** Default "auto". */
    refit_execution?: "auto" | "batched_score" | "union_batched_score" | "grouped_score" | "individual";
    /** Default 1. */
    refit_auto_max_extra_fraction?: number;
    /** Default "inherit". */
    refit_moment_policy?: "inherit" | "auto" | "materialized" | "force";
    /** Default "inherit". */
    final_moment_policy?: "inherit" | "auto" | "materialized" | "force";
    /** Default false. */
    cuda_pls_parallel_folds?: boolean;
    /** Default false. */
    cuda_pls_many_batched?: boolean;
    /** Default 1024. */
    cuda_pls_min_device_features?: number;
}
/** Native `aom_pop.aom_staged_chain_campaign` (regressor). */
export declare class AomStagedChainCampaign extends NativeEstimator implements Regressor {
    readonly methodId = "aom_pop.aom_staged_chain_campaign";
    readonly paramTypes: {
        readonly chain_offsets: "int_array";
        readonly op_kinds: "int_array";
        readonly param_offsets: "int_array";
        readonly chain_params: "double_array";
        readonly cv: "int";
        readonly ridge_lambdas: "double_array";
        readonly pls_components: "int_array";
        readonly heads: "enum";
        readonly center_x: "bool";
        readonly scale_x: "bool";
        readonly center_y: "bool";
        readonly scale_y: "bool";
        readonly moment_policy: "enum";
        readonly stage_offsets: "int_array";
        readonly pls_score_mode: "enum";
        readonly top_k: "int";
        readonly refit_top_k: "int";
        readonly refit_per_head_top_k: "int";
        readonly final_rank: "int";
        readonly chain_chunk_size: "int";
        readonly split_head_scoring: "bool";
        readonly refit_execution: "enum";
        readonly refit_auto_max_extra_fraction: "double";
        readonly refit_moment_policy: "enum";
        readonly final_moment_policy: "enum";
        readonly cuda_pls_parallel_folds: "bool";
        readonly cuda_pls_many_batched: "bool";
        readonly cuda_pls_min_device_features: "int";
    };
    constructor(params?: AomStagedChainCampaignParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of AOMSweep; unset values take the native defaults. */
export interface AOMSweepParams {
    /** Default "compact". */
    profile?: "compact" | "wide";
    /** Default 5. */
    cv?: number;
    /** Default [0.01, 0.1, 1, 10]. */
    ridge_lambdas?: number[];
    /** Default []. */
    pls_components?: number[];
    /** Default "ridge". */
    heads?: "ridge" | "pls" | "ridge_pls";
    /** Default true. */
    center_x?: boolean;
    /** Default true. */
    scale_x?: boolean;
    /** Default true. */
    center_y?: boolean;
    /** Default true. */
    scale_y?: boolean;
    /** Default "auto". */
    moment_policy?: "auto" | "materialized" | "force";
}
/** Native `aom_pop.aom_sweep` (regressor). */
export declare class AOMSweep extends NativeEstimator implements Regressor {
    readonly methodId = "aom_pop.aom_sweep";
    readonly paramTypes: {
        readonly profile: "enum";
        readonly cv: "int";
        readonly ridge_lambdas: "double_array";
        readonly pls_components: "int_array";
        readonly heads: "enum";
        readonly center_x: "bool";
        readonly scale_x: "bool";
        readonly center_y: "bool";
        readonly scale_y: "bool";
        readonly moment_policy: "enum";
    };
    constructor(params?: AOMSweepParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of AOMCalibration; unset values take the native defaults. */
export interface AOMCalibrationParams {
    /** Default "pls". */
    head?: "pls" | "ridge";
    /** Default false. */
    fast?: boolean;
    /** Default 25. */
    max_components?: number;
    /** Default []. */
    alphas?: number[];
    /** Default 3. */
    cv?: number;
    /** Default [0, 1, 2]. */
    branches?: number[];
    /** Default 1. */
    max_depth?: number;
    /** Default 200. */
    rank?: number;
}
/** Native `aom_pop.calibration` (regressor). */
export declare class AOMCalibration extends NativeEstimator implements Regressor {
    readonly methodId = "aom_pop.calibration";
    readonly paramTypes: {
        readonly head: "enum";
        readonly fast: "bool";
        readonly max_components: "int";
        readonly alphas: "double_array";
        readonly cv: "int";
        readonly branches: "int_array";
        readonly max_depth: "int";
        readonly rank: "int";
    };
    constructor(params?: AOMCalibrationParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of LinearRidgeGrid; unset values take the native defaults. */
export interface LinearRidgeGridParams {
}
/** Native `aom_pop.linear_ridge_grid` (generic). */
export declare class LinearRidgeGrid extends NativeProcedure implements Procedure {
    readonly methodId = "aom_pop.linear_ridge_grid";
    readonly paramTypes: {};
    constructor(params?: LinearRidgeGridParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of LinearStackCompress; unset values take the native defaults. */
export interface LinearStackCompressParams {
    /** Required. */
    base_intercepts?: number[];
    /** Required. */
    meta_weights?: number[];
    /** Required. */
    meta_intercept?: number[];
}
/** Native `aom_pop.linear_stack_compress` (generic). */
export declare class LinearStackCompress extends NativeProcedure implements Procedure {
    readonly methodId = "aom_pop.linear_stack_compress";
    readonly paramTypes: {
        readonly base_intercepts: "double_array";
        readonly meta_weights: "double_array";
        readonly meta_intercept: "double_array";
    };
    constructor(params?: LinearStackCompressParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of AOMOperatorPLSStack; unset values take the native defaults. */
export interface AOMOperatorPLSStackParams {
    /** Default "compact". */
    profile?: "compact" | "wide";
    /** Default 5. */
    cv?: number;
    /** Default [2, 4, 8]. */
    components?: number[];
    /** Default [0.001, 0.01, 0.1, 1, 10, 100]. */
    alphas?: number[];
    /** Default 0. */
    std_penalty?: number;
    /** Default 0. */
    gap_penalty?: number;
}
/** Native `aom_pop.operator_pls_stack` (regressor). */
export declare class AOMOperatorPLSStack extends NativeEstimator implements Regressor {
    readonly methodId = "aom_pop.operator_pls_stack";
    readonly paramTypes: {
        readonly profile: "enum";
        readonly cv: "int";
        readonly components: "int_array";
        readonly alphas: "double_array";
        readonly std_penalty: "double";
        readonly gap_penalty: "double";
    };
    constructor(params?: AOMOperatorPLSStackParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of POPPLS; unset values take the native defaults. */
export interface POPPLSParams {
    /** Default 15. */
    max_components?: number;
    /** Default [0, 8, 8, 9, 9, 9, 7, 7, 15]. */
    op_kinds?: number[];
    /** Default [0, 0, 2, 4, 7, 10, 13, 14, 15, 16]. */
    param_offsets?: number[];
    /** Default [11, 2, 21, 3, 11, 2, 1, 21, 3, 1, 11, 2, 2, 1, 2, 1]. */
    op_params?: number[];
    /** Default 5. */
    cv?: number;
}
/** Native `aom_pop.pop_pls` (regressor). */
export declare class POPPLS extends NativeEstimator implements Regressor {
    readonly methodId = "aom_pop.pop_pls";
    readonly paramTypes: {
        readonly max_components: "int";
        readonly op_kinds: "int_array";
        readonly param_offsets: "int_array";
        readonly op_params: "double_array";
        readonly cv: "int";
    };
    constructor(params?: POPPLSParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of AOMRidgeActiveSuperblock; unset values take the native defaults. */
export interface AOMRidgeActiveSuperblockParams {
    /** Default [0, 7, 7, 8, 8, 9, 9, 10, 15]. */
    op_kinds?: number[];
    /** Default [0, 0, 1, 2, 4, 6, 9, 12, 15, 16]. */
    param_offsets?: number[];
    /** Default [1, 2, 5, 2, 7, 2, 7, 2, 1, 11, 2, 2, 5, 5, 1, 1]. */
    op_params?: number[];
    /** Default [0.0001, 0.01, 1, 100]. */
    alphas?: number[];
    /** Default 5. */
    cv?: number;
    /** Default 20. */
    active_top_m?: number;
    /** Default 0.98. */
    active_diversity_threshold?: number;
    /** Default "norm". */
    active_score_method?: "norm" | "kta" | "blend";
    /** Default 0. */
    active_max_per_family?: number;
    /** Default true. */
    keep_identity?: boolean;
    /** Default "rms". */
    block_scaling?: "rms" | "none";
    /** Default true. */
    center_x?: boolean;
    /** Default true. */
    center_y?: boolean;
}
/** Native `aom_pop.ridge_active_superblock` (regressor). */
export declare class AOMRidgeActiveSuperblock extends NativeEstimator implements Regressor {
    readonly methodId = "aom_pop.ridge_active_superblock";
    readonly paramTypes: {
        readonly op_kinds: "int_array";
        readonly param_offsets: "int_array";
        readonly op_params: "double_array";
        readonly alphas: "double_array";
        readonly cv: "int";
        readonly active_top_m: "int";
        readonly active_diversity_threshold: "double";
        readonly active_score_method: "enum";
        readonly active_max_per_family: "int";
        readonly keep_identity: "bool";
        readonly block_scaling: "enum";
        readonly center_x: "bool";
        readonly center_y: "bool";
    };
    constructor(params?: AOMRidgeActiveSuperblockParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of AOMRidgeBlender; unset values take the native defaults. */
export interface AOMRidgeBlenderParams {
    /** Default "compact". */
    profile?: "compact" | "wide";
    /** Default 5. */
    cv?: number;
    /** Default [0.0001, 0.01, 1, 100]. */
    ridge_lambdas?: number[];
    /** Default 0.01. */
    regularizer?: number;
    /** Default true. */
    center_x?: boolean;
    /** Default true. */
    scale_x?: boolean;
    /** Default true. */
    center_y?: boolean;
    /** Default true. */
    scale_y?: boolean;
}
/** Native `aom_pop.ridge_blender` (regressor). */
export declare class AOMRidgeBlender extends NativeEstimator implements Regressor {
    readonly methodId = "aom_pop.ridge_blender";
    readonly paramTypes: {
        readonly profile: "enum";
        readonly cv: "int";
        readonly ridge_lambdas: "double_array";
        readonly regularizer: "double";
        readonly center_x: "bool";
        readonly scale_x: "bool";
        readonly center_y: "bool";
        readonly scale_y: "bool";
    };
    constructor(params?: AOMRidgeBlenderParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of AOMRidgeGlobal; unset values take the native defaults. */
export interface AOMRidgeGlobalParams {
    /** Default [0, 7, 7, 8, 8, 9, 9, 10, 15]. */
    op_kinds?: number[];
    /** Default [0, 0, 1, 2, 4, 6, 9, 12, 15, 16]. */
    param_offsets?: number[];
    /** Default [1, 2, 5, 2, 7, 2, 7, 2, 1, 11, 2, 2, 5, 5, 1, 1]. */
    op_params?: number[];
    /** Default 5. */
    cv?: number;
    /** Default [0.0001, 0.01, 1, 100]. */
    ridge_lambdas?: number[];
    /** Default true. */
    center_x?: boolean;
    /** Default true. */
    scale_x?: boolean;
    /** Default true. */
    center_y?: boolean;
    /** Default true. */
    scale_y?: boolean;
    /** Default "auto". */
    moment_policy?: "auto" | "materialized" | "force";
}
/** Native `aom_pop.ridge_global` (regressor). */
export declare class AOMRidgeGlobal extends NativeEstimator implements Regressor {
    readonly methodId = "aom_pop.ridge_global";
    readonly paramTypes: {
        readonly op_kinds: "int_array";
        readonly param_offsets: "int_array";
        readonly op_params: "double_array";
        readonly cv: "int";
        readonly ridge_lambdas: "double_array";
        readonly center_x: "bool";
        readonly scale_x: "bool";
        readonly center_y: "bool";
        readonly scale_y: "bool";
        readonly moment_policy: "enum";
    };
    constructor(params?: AOMRidgeGlobalParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of AOMRidgeMKLSuperblock; unset values take the native defaults. */
export interface AOMRidgeMKLSuperblockParams {
    /** Default [0, 7, 7, 8, 8, 9, 9, 10, 15]. */
    op_kinds?: number[];
    /** Default [0, 0, 1, 2, 4, 6, 9, 12, 15, 16]. */
    param_offsets?: number[];
    /** Default [1, 2, 5, 2, 7, 2, 7, 2, 1, 11, 2, 2, 5, 5, 1, 1]. */
    op_params?: number[];
    /** Default [0.0001, 0.01, 1, 100]. */
    alphas?: number[];
    /** Default 5. */
    cv?: number;
    /** Default 6. */
    mkl_top_k?: number;
    /** Default "none". */
    block_scaling?: "rms" | "none" | "trace";
    /** Default true. */
    center_x?: boolean;
    /** Default true. */
    center_y?: boolean;
    /** Default "min". */
    selection_rule?: "min" | "one_se";
    /** Default "kta". */
    weight_strategy?: "kta" | "uniform" | "manual" | "sparse_nnls";
    /** Default []. */
    weights?: number[];
    /** Default 0. */
    identity_shrinkage?: number;
    /** Default "raise". */
    zero_trace_policy?: "raise" | "drop";
    /** Default 1e-12. */
    zero_trace_threshold?: number;
    /** Default false. */
    return_kernels?: boolean;
    /** Default 200. */
    nnls_iters?: number;
    /** Default 4. */
    max_chains?: number;
}
/** Native `aom_pop.ridge_mkl_superblock` (regressor). */
export declare class AOMRidgeMKLSuperblock extends NativeEstimator implements Regressor {
    readonly methodId = "aom_pop.ridge_mkl_superblock";
    readonly paramTypes: {
        readonly op_kinds: "int_array";
        readonly param_offsets: "int_array";
        readonly op_params: "double_array";
        readonly alphas: "double_array";
        readonly cv: "int";
        readonly mkl_top_k: "int";
        readonly block_scaling: "enum";
        readonly center_x: "bool";
        readonly center_y: "bool";
        readonly selection_rule: "enum";
        readonly weight_strategy: "enum";
        readonly weights: "double_array";
        readonly identity_shrinkage: "double";
        readonly zero_trace_policy: "enum";
        readonly zero_trace_threshold: "double";
        readonly return_kernels: "bool";
        readonly nnls_iters: "int";
        readonly max_chains: "int";
    };
    constructor(params?: AOMRidgeMKLSuperblockParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of AOMRidgeSuperblock; unset values take the native defaults. */
export interface AOMRidgeSuperblockParams {
    /** Default [0, 7, 7, 8, 8, 9, 9, 10, 15]. */
    op_kinds?: number[];
    /** Default [0, 0, 1, 2, 4, 6, 9, 12, 15, 16]. */
    param_offsets?: number[];
    /** Default [1, 2, 5, 2, 7, 2, 7, 2, 1, 11, 2, 2, 5, 5, 1, 1]. */
    op_params?: number[];
    /** Default [0.0001, 0.01, 1, 100]. */
    alphas?: number[];
    /** Default 5. */
    cv?: number;
    /** Default "rms". */
    block_scaling?: "rms" | "none";
    /** Default true. */
    center_x?: boolean;
    /** Default true. */
    center_y?: boolean;
    /** Default "min". */
    selection_rule?: "min" | "one_se";
}
/** Native `aom_pop.ridge_superblock` (regressor). */
export declare class AOMRidgeSuperblock extends NativeEstimator implements Regressor {
    readonly methodId = "aom_pop.ridge_superblock";
    readonly paramTypes: {
        readonly op_kinds: "int_array";
        readonly param_offsets: "int_array";
        readonly op_params: "double_array";
        readonly alphas: "double_array";
        readonly cv: "int";
        readonly block_scaling: "enum";
        readonly center_x: "bool";
        readonly center_y: "bool";
        readonly selection_rule: "enum";
    };
    constructor(params?: AOMRidgeSuperblockParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of AOMRobustHPO; unset values take the native defaults. */
export interface AOMRobustHPOParams {
    /** Default "compact". */
    profile?: "compact" | "wide";
    /** Default 5. */
    cv?: number;
    /** Default "ridge_pls". */
    heads?: "ridge" | "pls" | "ridge_pls";
}
/** Native `aom_pop.robust_hpo` (regressor). */
export declare class AOMRobustHPO extends NativeEstimator implements Regressor {
    readonly methodId = "aom_pop.robust_hpo";
    readonly paramTypes: {
        readonly profile: "enum";
        readonly cv: "int";
        readonly heads: "enum";
    };
    constructor(params?: AOMRobustHPOParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of LinearDrift; unset values take the native defaults. */
export interface LinearDriftParams {
    /** Default -0.05. */
    offset_min?: number;
    /** Default 0.05. */
    offset_max?: number;
    /** Default -0.01. */
    slope_min?: number;
    /** Default 0.01. */
    slope_max?: number;
    /** Optional: unset by default. */
    seed?: number;
    /** Default "uniform". */
    distribution?: "uniform" | "normal";
    /** Default 0. */
    offset_mean?: number;
    /** Default 0.025. */
    offset_std?: number;
    /** Default 0. */
    slope_mean?: number;
    /** Default 0.005. */
    slope_std?: number;
}
/** Native `augmentation.drift.linear_drift` (augmenter). */
export declare class LinearDrift extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.drift.linear_drift";
    readonly paramTypes: {
        readonly offset_min: "double";
        readonly offset_max: "double";
        readonly slope_min: "double";
        readonly slope_max: "double";
        readonly seed: "int";
        readonly distribution: "enum";
        readonly offset_mean: "double";
        readonly offset_std: "double";
        readonly slope_mean: "double";
        readonly slope_std: "double";
    };
    constructor(params?: LinearDriftParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of PathLength; unset values take the native defaults. */
export interface PathLengthParams {
    /** Default 0.05. */
    path_length_std?: number;
    /** Default 0.1. */
    min_path_length?: number;
    /** Optional: unset by default. */
    seed?: number;
    /** Default "sample". */
    variation_scope?: "sample" | "batch";
}
/** Native `augmentation.drift.path_length` (augmenter). */
export declare class PathLength extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.drift.path_length";
    readonly paramTypes: {
        readonly path_length_std: "double";
        readonly min_path_length: "double";
        readonly seed: "int";
        readonly variation_scope: "enum";
    };
    constructor(params?: PathLengthParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of PolyDrift; unset values take the native defaults. */
export interface PolyDriftParams {
    /** Default [-0.01, -0.01, -0.01]. */
    coeff_min?: number[];
    /** Default [0.01, 0.01, 0.01]. */
    coeff_max?: number[];
    /** Optional: unset by default. */
    seed?: number;
    /** Default "uniform". */
    distribution?: "uniform" | "normal";
    /** Default []. */
    coeff_mean?: number[];
    /** Default []. */
    coeff_std?: number[];
}
/** Native `augmentation.drift.poly_drift` (augmenter). */
export declare class PolyDrift extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.drift.poly_drift";
    readonly paramTypes: {
        readonly coeff_min: "double_array";
        readonly coeff_max: "double_array";
        readonly seed: "int";
        readonly distribution: "enum";
        readonly coeff_mean: "double_array";
        readonly coeff_std: "double_array";
    };
    constructor(params?: PolyDriftParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of DetectorRolloff; unset values take the native defaults. */
export interface DetectorRolloffParams {
    /** Default "generic_nir". */
    detector_model?: "ingaas_standard" | "ingaas_extended" | "pbs" | "silicon_ccd" | "generic_nir";
    /** Default 1. */
    effect_strength?: number;
    /** Default 0.02. */
    noise_amplification?: number;
    /** Default true. */
    include_baseline_distortion?: boolean;
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `augmentation.edge_artifacts.detector_rolloff` (augmenter). Required inputs: axis. */
export declare class DetectorRolloff extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.edge_artifacts.detector_rolloff";
    readonly paramTypes: {
        readonly detector_model: "enum";
        readonly effect_strength: "double";
        readonly noise_amplification: "double";
        readonly include_baseline_distortion: "bool";
        readonly seed: "int";
    };
    constructor(params?: DetectorRolloffParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of EdgeArtifacts; unset values take the native defaults. */
export interface EdgeArtifactsParams {
    /** Default true. */
    detector_roll_off?: boolean;
    /** Default true. */
    stray_light?: boolean;
    /** Default true. */
    edge_curvature?: boolean;
    /** Default true. */
    truncated_peaks?: boolean;
    /** Default 1. */
    overall_strength?: number;
    /** Default "generic_nir". */
    detector_model?: "ingaas_standard" | "ingaas_extended" | "pbs" | "silicon_ccd" | "generic_nir";
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `augmentation.edge_artifacts.edge_artifacts` (augmenter). Required inputs: axis. */
export declare class EdgeArtifacts extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.edge_artifacts.edge_artifacts";
    readonly paramTypes: {
        readonly detector_roll_off: "bool";
        readonly stray_light: "bool";
        readonly edge_curvature: "bool";
        readonly truncated_peaks: "bool";
        readonly overall_strength: "double";
        readonly detector_model: "enum";
        readonly seed: "int";
    };
    constructor(params?: EdgeArtifactsParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of EdgeCurvature; unset values take the native defaults. */
export interface EdgeCurvatureParams {
    /** Default 0.02. */
    curvature_strength?: number;
    /** Default "random". */
    curvature_type?: "random" | "smile" | "frown" | "asymmetric";
    /** Default 0. */
    asymmetry?: number;
    /** Default 0.7. */
    edge_focus?: number;
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `augmentation.edge_artifacts.edge_curvature` (augmenter). Required inputs: axis. */
export declare class EdgeCurvature extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.edge_artifacts.edge_curvature";
    readonly paramTypes: {
        readonly curvature_strength: "double";
        readonly curvature_type: "enum";
        readonly asymmetry: "double";
        readonly edge_focus: "double";
        readonly seed: "int";
    };
    constructor(params?: EdgeCurvatureParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of StrayLight; unset values take the native defaults. */
export interface StrayLightParams {
    /** Default 0.001. */
    stray_light_fraction?: number;
    /** Default 2. */
    edge_enhancement?: number;
    /** Default 0.1. */
    edge_width?: number;
    /** Default true. */
    include_peak_truncation?: boolean;
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `augmentation.edge_artifacts.stray_light` (augmenter). */
export declare class StrayLight extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.edge_artifacts.stray_light";
    readonly paramTypes: {
        readonly stray_light_fraction: "double";
        readonly edge_enhancement: "double";
        readonly edge_width: "double";
        readonly include_peak_truncation: "bool";
        readonly seed: "int";
    };
    constructor(params?: StrayLightParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of TruncatedPeak; unset values take the native defaults. */
export interface TruncatedPeakParams {
    /** Default 0.5. */
    peak_probability?: number;
    /** Default 0.01. */
    amplitude_min?: number;
    /** Default 0.1. */
    amplitude_max?: number;
    /** Default 50. */
    width_min?: number;
    /** Default 200. */
    width_max?: number;
    /** Default true. */
    left_edge?: boolean;
    /** Default true. */
    right_edge?: boolean;
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `augmentation.edge_artifacts.truncated_peak` (augmenter). Required inputs: axis. */
export declare class TruncatedPeak extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.edge_artifacts.truncated_peak";
    readonly paramTypes: {
        readonly peak_probability: "double";
        readonly amplitude_min: "double";
        readonly amplitude_max: "double";
        readonly width_min: "double";
        readonly width_max: "double";
        readonly left_edge: "bool";
        readonly right_edge: "bool";
        readonly seed: "int";
    };
    constructor(params?: TruncatedPeakParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of Moisture; unset values take the native defaults. */
export interface MoistureParams {
    /** Default 0. */
    water_activity_delta?: number;
    /** Default false. */
    use_aw_range?: boolean;
    /** Default 0. */
    aw_low?: number;
    /** Default 1. */
    aw_high?: number;
    /** Default 0.5. */
    reference_water_activity?: number;
    /** Default 0.3. */
    free_water_fraction?: number;
    /** Default 25. */
    bound_water_shift?: number;
    /** Default 0.1. */
    moisture_content?: number;
    /** Default true. */
    enable_shift?: boolean;
    /** Default true. */
    enable_intensity?: boolean;
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `augmentation.environmental.moisture` (augmenter). Required inputs: axis. */
export declare class Moisture extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.environmental.moisture";
    readonly paramTypes: {
        readonly water_activity_delta: "double";
        readonly use_aw_range: "bool";
        readonly aw_low: "double";
        readonly aw_high: "double";
        readonly reference_water_activity: "double";
        readonly free_water_fraction: "double";
        readonly bound_water_shift: "double";
        readonly moisture_content: "double";
        readonly enable_shift: "bool";
        readonly enable_intensity: "bool";
        readonly seed: "int";
    };
    constructor(params?: MoistureParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of Temperature; unset values take the native defaults. */
export interface TemperatureParams {
    /** Default 0. */
    temperature_delta?: number;
    /** Default false. */
    use_temp_range?: boolean;
    /** Default -5. */
    temp_low?: number;
    /** Default 5. */
    temp_high?: number;
    /** Default true. */
    enable_shift?: boolean;
    /** Default true. */
    enable_intensity?: boolean;
    /** Default true. */
    enable_broadening?: boolean;
    /** Default true. */
    region_specific?: boolean;
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `augmentation.environmental.temperature` (augmenter). Required inputs: axis. */
export declare class Temperature extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.environmental.temperature";
    readonly paramTypes: {
        readonly temperature_delta: "double";
        readonly use_temp_range: "bool";
        readonly temp_low: "double";
        readonly temp_high: "double";
        readonly enable_shift: "bool";
        readonly enable_intensity: "bool";
        readonly enable_broadening: "bool";
        readonly region_specific: "bool";
        readonly seed: "int";
    };
    constructor(params?: TemperatureParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of LocalMixup; unset values take the native defaults. */
export interface LocalMixupParams {
    /** Default 0.2. */
    alpha?: number;
    /** Default 5. */
    k_neighbors?: number;
    /** Optional: unset by default. */
    seed?: number;
    /** Default false. */
    return_lineage?: boolean;
}
/** Native `augmentation.mixup.local_mixup` (augmenter). Required inputs: y. */
export declare class LocalMixup extends NativeProcedure implements TargetMixingAugmenter {
    readonly methodId = "augmentation.mixup.local_mixup";
    readonly paramTypes: {
        readonly alpha: "double";
        readonly k_neighbors: "int";
        readonly seed: "int";
        readonly return_lineage: "bool";
    };
    constructor(params?: LocalMixupParams);
    augment(X: Matrix, y: Matrix | Float64Array | ArrayLike<number>, axis?: Float64Array | number[]): TargetMixingResult;
}
/** Parameters of Mixup; unset values take the native defaults. */
export interface MixupParams {
    /** Default 0.2. */
    alpha?: number;
    /** Optional: unset by default. */
    seed?: number;
    /** Default false. */
    return_lineage?: boolean;
    /** Default false. */
    per_batch?: boolean;
}
/** Native `augmentation.mixup.mixup` (augmenter). Required inputs: y. */
export declare class Mixup extends NativeProcedure implements TargetMixingAugmenter {
    readonly methodId = "augmentation.mixup.mixup";
    readonly paramTypes: {
        readonly alpha: "double";
        readonly seed: "int";
        readonly return_lineage: "bool";
        readonly per_batch: "bool";
    };
    constructor(params?: MixupParams);
    augment(X: Matrix, y: Matrix | Float64Array | ArrayLike<number>, axis?: Float64Array | number[]): TargetMixingResult;
}
/** Parameters of DetectorNoise; unset values take the native defaults. */
export interface DetectorNoiseParams {
    /** Default "absorbance". */
    signal?: "absorbance" | "intensity";
    /** Default 1000000. */
    reference_electrons?: number;
    /** Default 0. */
    dark_electrons?: number;
    /** Default true. */
    shot_noise?: boolean;
    /** Default 100. */
    read_noise?: number;
    /** Default 0. */
    flicker_noise?: number;
    /** Default 1. */
    flicker_exponent?: number;
    /** Default 0. */
    full_well?: number;
    /** Default 0. */
    adc_bits?: number;
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `augmentation.noise.detector_noise` (augmenter). */
export declare class DetectorNoise extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.noise.detector_noise";
    readonly paramTypes: {
        readonly signal: "enum";
        readonly reference_electrons: "double";
        readonly dark_electrons: "double";
        readonly shot_noise: "bool";
        readonly read_noise: "double";
        readonly flicker_noise: "double";
        readonly flicker_exponent: "double";
        readonly full_well: "double";
        readonly adc_bits: "int";
        readonly seed: "int";
    };
    constructor(params?: DetectorNoiseParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of GaussianNoise; unset values take the native defaults. */
export interface GaussianNoiseParams {
    /** Default 0.01. */
    sigma?: number;
    /** Optional: unset by default. */
    seed?: number;
    /** Default "sample". */
    variation_scope?: "sample" | "batch";
    /** Default 0. */
    smoothing_kernel_width?: number;
}
/** Native `augmentation.noise.gaussian_noise` (augmenter). */
export declare class GaussianNoise extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.noise.gaussian_noise";
    readonly paramTypes: {
        readonly sigma: "double";
        readonly seed: "int";
        readonly variation_scope: "enum";
        readonly smoothing_kernel_width: "double";
    };
    constructor(params?: GaussianNoiseParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of HeteroNoise; unset values take the native defaults. */
export interface HeteroNoiseParams {
    /** Default 0.001. */
    noise_base?: number;
    /** Default 0.01. */
    noise_signal_dep?: number;
    /** Optional: unset by default. */
    seed?: number;
    /** Default "sample". */
    variation_scope?: "sample" | "batch";
}
/** Native `augmentation.noise.hetero_noise` (augmenter). */
export declare class HeteroNoise extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.noise.hetero_noise";
    readonly paramTypes: {
        readonly noise_base: "double";
        readonly noise_signal_dep: "double";
        readonly seed: "int";
        readonly variation_scope: "enum";
    };
    constructor(params?: HeteroNoiseParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of MultiplicativeNoise; unset values take the native defaults. */
export interface MultiplicativeNoiseParams {
    /** Default 0.01. */
    sigma_gain?: number;
    /** Optional: unset by default. */
    seed?: number;
    /** Default "sample". */
    variation_scope?: "sample" | "batch";
    /** Default false. */
    per_wavelength?: boolean;
}
/** Native `augmentation.noise.multiplicative_noise` (augmenter). */
export declare class MultiplicativeNoise extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.noise.multiplicative_noise";
    readonly paramTypes: {
        readonly sigma_gain: "double";
        readonly seed: "int";
        readonly variation_scope: "enum";
        readonly per_wavelength: "bool";
    };
    constructor(params?: MultiplicativeNoiseParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of SpikeNoise; unset values take the native defaults. */
export interface SpikeNoiseParams {
    /** Default 1. */
    n_spikes_min?: number;
    /** Default 3. */
    n_spikes_max?: number;
    /** Default -0.1. */
    amplitude_min?: number;
    /** Default 0.1. */
    amplitude_max?: number;
    /** Optional: unset by default. */
    seed?: number;
    /** Default "sample". */
    variation_scope?: "sample" | "batch";
}
/** Native `augmentation.noise.spike_noise` (augmenter). */
export declare class SpikeNoise extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.noise.spike_noise";
    readonly paramTypes: {
        readonly n_spikes_min: "int";
        readonly n_spikes_max: "int";
        readonly amplitude_min: "double";
        readonly amplitude_max: "double";
        readonly seed: "int";
        readonly variation_scope: "enum";
    };
    constructor(params?: SpikeNoiseParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of RandomXOp; unset values take the native defaults. */
export interface RandomXOpParams {
    /** Default "multiply". */
    op_kind?: "multiply" | "add" | "subtract";
    /** Default 0.97. */
    operator_range_min?: number;
    /** Default 1.03. */
    operator_range_max?: number;
    /** Optional: unset by default. */
    seed?: number;
    /** Default "float64". */
    arithmetic?: "float64" | "float32";
}
/** Native `augmentation.random.random_x_op` (augmenter). */
export declare class RandomXOp extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.random.random_x_op";
    readonly paramTypes: {
        readonly op_kind: "enum";
        readonly operator_range_min: "double";
        readonly operator_range_max: "double";
        readonly seed: "int";
        readonly arithmetic: "enum";
    };
    constructor(params?: RandomXOpParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of RotateTranslate; unset values take the native defaults. */
export interface RotateTranslateParams {
    /** Default 2. */
    p_range?: number;
    /** Default 3. */
    y_factor?: number;
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `augmentation.random.rotate_translate` (augmenter). */
export declare class RotateTranslate extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.random.rotate_translate";
    readonly paramTypes: {
        readonly p_range: "double";
        readonly y_factor: "double";
        readonly seed: "int";
    };
    constructor(params?: RotateTranslateParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of BatchEffect; unset values take the native defaults. */
export interface BatchEffectParams {
    /** Default 0. */
    offset_std?: number;
    /** Default 0. */
    slope_std?: number;
    /** Default 0. */
    gain_std?: number;
    /** Default "sample". */
    variation_scope?: "sample" | "batch";
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `augmentation.scattering.batch_effect` (augmenter). */
export declare class BatchEffect extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.scattering.batch_effect";
    readonly paramTypes: {
        readonly offset_std: "double";
        readonly slope_std: "double";
        readonly gain_std: "double";
        readonly variation_scope: "enum";
        readonly seed: "int";
    };
    constructor(params?: BatchEffectParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of DeadBand; unset values take the native defaults. */
export interface DeadBandParams {
    /** Default 1. */
    n_bands?: number;
    /** Default 5. */
    width_low?: number;
    /** Default 10. */
    width_high?: number;
    /** Default 0.05. */
    noise_std?: number;
    /** Default 0. */
    probability?: number;
    /** Default "sample". */
    variation_scope?: "sample" | "batch";
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `augmentation.scattering.dead_band` (augmenter). */
export declare class DeadBand extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.scattering.dead_band";
    readonly paramTypes: {
        readonly n_bands: "int";
        readonly width_low: "int";
        readonly width_high: "int";
        readonly noise_std: "double";
        readonly probability: "double";
        readonly variation_scope: "enum";
        readonly seed: "int";
    };
    constructor(params?: DeadBandParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of EMSCDistort; unset values take the native defaults. */
export interface EMSCDistortParams {
    /** Default 0.9. */
    mult_low?: number;
    /** Default 1.1. */
    mult_high?: number;
    /** Default -0.05. */
    add_low?: number;
    /** Default 0.05. */
    add_high?: number;
    /** Default 2. */
    polynomial_order?: number;
    /** Default 0.02. */
    polynomial_strength?: number;
    /** Default 0.3. */
    correlation?: number;
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `augmentation.scattering.emsc_distort` (augmenter). Required inputs: axis. */
export declare class EMSCDistort extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.scattering.emsc_distort";
    readonly paramTypes: {
        readonly mult_low: "double";
        readonly mult_high: "double";
        readonly add_low: "double";
        readonly add_high: "double";
        readonly polynomial_order: "int";
        readonly polynomial_strength: "double";
        readonly correlation: "double";
        readonly seed: "int";
    };
    constructor(params?: EMSCDistortParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of InstrumentBroaden; unset values take the native defaults. */
export interface InstrumentBroadenParams {
    /** Default 5. */
    fwhm?: number;
    /** Default false. */
    use_fwhm_range?: boolean;
    /** Default 3. */
    fwhm_low?: number;
    /** Default 8. */
    fwhm_high?: number;
    /** Default "sample". */
    variation_scope?: "sample" | "batch";
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `augmentation.scattering.instrument_broaden` (augmenter). */
export declare class InstrumentBroaden extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.scattering.instrument_broaden";
    readonly paramTypes: {
        readonly fwhm: "double";
        readonly use_fwhm_range: "bool";
        readonly fwhm_low: "double";
        readonly fwhm_high: "double";
        readonly variation_scope: "enum";
        readonly seed: "int";
    };
    constructor(params?: InstrumentBroadenParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of ParticleSize; unset values take the native defaults. */
export interface ParticleSizeParams {
    /** Default 50. */
    mean_size_um?: number;
    /** Default 15. */
    size_variation_um?: number;
    /** Default false. */
    use_size_range?: boolean;
    /** Default 5. */
    size_range_low_um?: number;
    /** Default 500. */
    size_range_high_um?: number;
    /** Default 50. */
    reference_size_um?: number;
    /** Default 1.5. */
    wavelength_exponent?: number;
    /** Default 0.1. */
    size_effect_strength?: number;
    /** Default true. */
    include_path_length?: boolean;
    /** Default 0.5. */
    path_length_sensitivity?: number;
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `augmentation.scattering.particle_size` (augmenter). Required inputs: axis. */
export declare class ParticleSize extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.scattering.particle_size";
    readonly paramTypes: {
        readonly mean_size_um: "double";
        readonly size_variation_um: "double";
        readonly use_size_range: "bool";
        readonly size_range_low_um: "double";
        readonly size_range_high_um: "double";
        readonly reference_size_um: "double";
        readonly wavelength_exponent: "double";
        readonly size_effect_strength: "double";
        readonly include_path_length: "bool";
        readonly path_length_sensitivity: "double";
        readonly seed: "int";
    };
    constructor(params?: ParticleSizeParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of ScatterSimMSC; unset values take the native defaults. */
export interface ScatterSimMSCParams {
    /** Default -0.05. */
    a_low?: number;
    /** Default 0.05. */
    a_high?: number;
    /** Default 0.9. */
    b_low?: number;
    /** Default 1.1. */
    b_high?: number;
    /** Optional: unset by default. */
    seed?: number;
    /** Default []. */
    reference?: number[];
}
/** Native `augmentation.scattering.scatter_sim_msc` (augmenter). */
export declare class ScatterSimMSC extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.scattering.scatter_sim_msc";
    readonly paramTypes: {
        readonly a_low: "double";
        readonly a_high: "double";
        readonly b_low: "double";
        readonly b_high: "double";
        readonly seed: "int";
        readonly reference: "double_array";
    };
    constructor(params?: ScatterSimMSCParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of BandMask; unset values take the native defaults. */
export interface BandMaskParams {
    /** Default 1. */
    n_bands_lo?: number;
    /** Default 3. */
    n_bands_hi?: number;
    /** Default 5. */
    bw_lo?: number;
    /** Default 15. */
    bw_hi?: number;
    /** Default "zero". */
    mode?: "zero" | "interp";
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `augmentation.spectral.band_mask` (augmenter). */
export declare class BandMask extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.spectral.band_mask";
    readonly paramTypes: {
        readonly n_bands_lo: "int";
        readonly n_bands_hi: "int";
        readonly bw_lo: "int";
        readonly bw_hi: "int";
        readonly mode: "enum";
        readonly seed: "int";
    };
    constructor(params?: BandMaskParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of BandPerturb; unset values take the native defaults. */
export interface BandPerturbParams {
    /** Default 3. */
    n_bands?: number;
    /** Default 5. */
    bw_lo?: number;
    /** Default 15. */
    bw_hi?: number;
    /** Default 0.9. */
    gain_lo?: number;
    /** Default 1.1. */
    gain_hi?: number;
    /** Default -0.01. */
    offset_lo?: number;
    /** Default 0.01. */
    offset_hi?: number;
    /** Optional: unset by default. */
    seed?: number;
    /** Default "sample". */
    variation_scope?: "sample" | "batch";
}
/** Native `augmentation.spectral.band_perturb` (augmenter). */
export declare class BandPerturb extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.spectral.band_perturb";
    readonly paramTypes: {
        readonly n_bands: "int";
        readonly bw_lo: "int";
        readonly bw_hi: "int";
        readonly gain_lo: "double";
        readonly gain_hi: "double";
        readonly offset_lo: "double";
        readonly offset_hi: "double";
        readonly seed: "int";
        readonly variation_scope: "enum";
    };
    constructor(params?: BandPerturbParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of ChannelDropout; unset values take the native defaults. */
export interface ChannelDropoutParams {
    /** Default 0.05. */
    dropout_prob?: number;
    /** Default "zero". */
    mode?: "zero" | "interp";
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `augmentation.spectral.channel_dropout` (augmenter). */
export declare class ChannelDropout extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.spectral.channel_dropout";
    readonly paramTypes: {
        readonly dropout_prob: "double";
        readonly mode: "enum";
        readonly seed: "int";
    };
    constructor(params?: ChannelDropoutParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of GaussJitter; unset values take the native defaults. */
export interface GaussJitterParams {
    /** Default 0.5. */
    sigma_lo?: number;
    /** Default 1.5. */
    sigma_hi?: number;
    /** Default 9. */
    kernel_width?: number;
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `augmentation.spectral.gauss_jitter` (augmenter). */
export declare class GaussJitter extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.spectral.gauss_jitter";
    readonly paramTypes: {
        readonly sigma_lo: "double";
        readonly sigma_hi: "double";
        readonly kernel_width: "int";
        readonly seed: "int";
    };
    constructor(params?: GaussJitterParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of LocalClip; unset values take the native defaults. */
export interface LocalClipParams {
    /** Default 1. */
    n_regions?: number;
    /** Default 5. */
    width_lo?: number;
    /** Default 15. */
    width_hi?: number;
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `augmentation.spectral.local_clip` (augmenter). */
export declare class LocalClip extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.spectral.local_clip";
    readonly paramTypes: {
        readonly n_regions: "int";
        readonly width_lo: "int";
        readonly width_hi: "int";
        readonly seed: "int";
    };
    constructor(params?: LocalClipParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of MagnitudeWarp; unset values take the native defaults. */
export interface MagnitudeWarpParams {
    /** Default 5. */
    n_control_points?: number;
    /** Default 0.9. */
    gain_lo?: number;
    /** Default 1.1. */
    gain_hi?: number;
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `augmentation.spectral.magnitude_warp` (augmenter). */
export declare class MagnitudeWarp extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.spectral.magnitude_warp";
    readonly paramTypes: {
        readonly n_control_points: "int";
        readonly gain_lo: "double";
        readonly gain_hi: "double";
        readonly seed: "int";
    };
    constructor(params?: MagnitudeWarpParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of UnsharpMask; unset values take the native defaults. */
export interface UnsharpMaskParams {
    /** Default 0.1. */
    amount_lo?: number;
    /** Default 0.5. */
    amount_hi?: number;
    /** Default 1. */
    sigma?: number;
    /** Default 11. */
    kernel_width?: number;
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `augmentation.spectral.unsharp_mask` (augmenter). */
export declare class UnsharpMask extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.spectral.unsharp_mask";
    readonly paramTypes: {
        readonly amount_lo: "double";
        readonly amount_hi: "double";
        readonly sigma: "double";
        readonly kernel_width: "int";
        readonly seed: "int";
    };
    constructor(params?: UnsharpMaskParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of SplineCurveSimplification; unset values take the native defaults. */
export interface SplineCurveSimplificationParams {
    /** Default -1. */
    spline_points?: number;
    /** Default false. */
    uniform?: boolean;
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `augmentation.splines.spline_curve_simplification` (augmenter). */
export declare class SplineCurveSimplification extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.splines.spline_curve_simplification";
    readonly paramTypes: {
        readonly spline_points: "int";
        readonly uniform: "bool";
        readonly seed: "int";
    };
    constructor(params?: SplineCurveSimplificationParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of SplineSmoothing; unset values take the native defaults. */
export interface SplineSmoothingParams {
    /** Optional: unset by default. */
    seed?: number;
    /** Default "none". */
    preset?: "none" | "scipy_1_18_1";
}
/** Native `augmentation.splines.spline_smoothing` (augmenter). */
export declare class SplineSmoothing extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.splines.spline_smoothing";
    readonly paramTypes: {
        readonly seed: "int";
        readonly preset: "enum";
    };
    constructor(params?: SplineSmoothingParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of SplineXPerturbations; unset values take the native defaults. */
export interface SplineXPerturbationsParams {
    /** Default 3. */
    spline_degree?: number;
    /** Default 0.05. */
    perturbation_density?: number;
    /** Default -0.1. */
    perturbation_range_min?: number;
    /** Default 0.1. */
    perturbation_range_max?: number;
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `augmentation.splines.spline_x_perturbations` (augmenter). */
export declare class SplineXPerturbations extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.splines.spline_x_perturbations";
    readonly paramTypes: {
        readonly spline_degree: "int";
        readonly perturbation_density: "double";
        readonly perturbation_range_min: "double";
        readonly perturbation_range_max: "double";
        readonly seed: "int";
    };
    constructor(params?: SplineXPerturbationsParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of SplineXSimplification; unset values take the native defaults. */
export interface SplineXSimplificationParams {
    /** Default -1. */
    spline_points?: number;
    /** Default false. */
    uniform?: boolean;
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `augmentation.splines.spline_x_simplification` (augmenter). */
export declare class SplineXSimplification extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.splines.spline_x_simplification";
    readonly paramTypes: {
        readonly spline_points: "int";
        readonly uniform: "bool";
        readonly seed: "int";
    };
    constructor(params?: SplineXSimplificationParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of SplineYPerturbations; unset values take the native defaults. */
export interface SplineYPerturbationsParams {
    /** Default -1. */
    spline_points?: number;
    /** Default 0.005. */
    perturbation_intensity?: number;
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `augmentation.splines.spline_y_perturbations` (augmenter). */
export declare class SplineYPerturbations extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.splines.spline_y_perturbations";
    readonly paramTypes: {
        readonly spline_points: "int";
        readonly perturbation_intensity: "double";
        readonly seed: "int";
    };
    constructor(params?: SplineYPerturbationsParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of LocalWarp; unset values take the native defaults. */
export interface LocalWarpParams {
    /** Default 5. */
    n_control_points?: number;
    /** Default 1. */
    max_shift?: number;
    /** Optional: unset by default. */
    seed?: number;
    /** Default "uniform". */
    distribution?: "uniform" | "normal";
    /** Default 0.5. */
    shift_std?: number;
}
/** Native `augmentation.wavelength.local_warp` (augmenter). */
export declare class LocalWarp extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.wavelength.local_warp";
    readonly paramTypes: {
        readonly n_control_points: "int";
        readonly max_shift: "double";
        readonly seed: "int";
        readonly distribution: "enum";
        readonly shift_std: "double";
    };
    constructor(params?: LocalWarpParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of WavelengthShift; unset values take the native defaults. */
export interface WavelengthShiftParams {
    /** Default -1. */
    shift_lo?: number;
    /** Default 1. */
    shift_hi?: number;
    /** Optional: unset by default. */
    seed?: number;
    /** Default "uniform". */
    distribution?: "uniform" | "normal";
    /** Default 0. */
    shift_mean?: number;
    /** Default 0.5. */
    shift_std?: number;
}
/** Native `augmentation.wavelength.wavelength_shift` (augmenter). */
export declare class WavelengthShift extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.wavelength.wavelength_shift";
    readonly paramTypes: {
        readonly shift_lo: "double";
        readonly shift_hi: "double";
        readonly seed: "int";
        readonly distribution: "enum";
        readonly shift_mean: "double";
        readonly shift_std: "double";
    };
    constructor(params?: WavelengthShiftParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of WavelengthStretch; unset values take the native defaults. */
export interface WavelengthStretchParams {
    /** Default 0.99. */
    stretch_lo?: number;
    /** Default 1.01. */
    stretch_hi?: number;
    /** Optional: unset by default. */
    seed?: number;
    /** Default "uniform". */
    distribution?: "uniform" | "normal";
    /** Default 1. */
    stretch_mean?: number;
    /** Default 0.005. */
    stretch_std?: number;
}
/** Native `augmentation.wavelength.wavelength_stretch` (augmenter). */
export declare class WavelengthStretch extends NativeProcedure implements Augmenter {
    readonly methodId = "augmentation.wavelength.wavelength_stretch";
    readonly paramTypes: {
        readonly stretch_lo: "double";
        readonly stretch_hi: "double";
        readonly seed: "int";
        readonly distribution: "enum";
        readonly stretch_mean: "double";
        readonly stretch_std: "double";
    };
    constructor(params?: WavelengthStretchParams);
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Parameters of AdjustedRandIndex; unset values take the native defaults. */
export interface AdjustedRandIndexParams {
    /** Default "undefined". */
    trivial_partition?: "undefined" | "perfect_match";
}
/** Native `diagnostics.adjusted_rand_index` (generic). Required inputs: labels, groups. */
export declare class AdjustedRandIndex extends NativeProcedure implements Procedure {
    readonly methodId = "diagnostics.adjusted_rand_index";
    readonly paramTypes: {
        readonly trivial_partition: "enum";
    };
    constructor(params?: AdjustedRandIndexParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of ApproximatePress; unset values take the native defaults. */
export interface ApproximatePressParams {
    /** Default 10. */
    max_components?: number;
}
/** Native `diagnostics.approximate_press` (generic). Required inputs: y. */
export declare class ApproximatePress extends NativeProcedure implements Procedure {
    readonly methodId = "diagnostics.approximate_press";
    readonly paramTypes: {
        readonly max_components: "int";
    };
    constructor(params?: ApproximatePressParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of BhAdjust; unset values take the native defaults. */
export interface BhAdjustParams {
}
/** Native `diagnostics.bh_adjust` (generic). */
export declare class BhAdjust extends NativeProcedure implements Procedure {
    readonly methodId = "diagnostics.bh_adjust";
    readonly paramTypes: {};
    constructor(params?: BhAdjustParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of ClassificationMetrics; unset values take the native defaults. */
export interface ClassificationMetricsParams {
    /** Default "labels". */
    prediction_kind?: "labels" | "binary_scores" | "probabilities";
}
/** Native `diagnostics.classification_metrics` (generic). Required inputs: y. */
export declare class ClassificationMetrics extends NativeProcedure implements Procedure {
    readonly methodId = "diagnostics.classification_metrics";
    readonly paramTypes: {
        readonly prediction_kind: "enum";
    };
    constructor(params?: ClassificationMetricsParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of ClusterJaccardMatrix; unset values take the native defaults. */
export interface ClusterJaccardMatrixParams {
    /** Required. */
    n_clusters_a?: number;
    /** Required. */
    n_clusters_b?: number;
}
/** Native `diagnostics.cluster_jaccard_matrix` (generic). Required inputs: labels, groups. */
export declare class ClusterJaccardMatrix extends NativeProcedure implements Procedure {
    readonly methodId = "diagnostics.cluster_jaccard_matrix";
    readonly paramTypes: {
        readonly n_clusters_a: "int";
        readonly n_clusters_b: "int";
    };
    constructor(params?: ClusterJaccardMatrixParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of CorrelationTest; unset values take the native defaults. */
export interface CorrelationTestParams {
    /** Default "pearson". */
    method?: "pearson" | "spearman";
    /** Default 999. */
    n_permutations?: number;
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `diagnostics.correlation_test` (generic). Required inputs: y. */
export declare class CorrelationTest extends NativeProcedure implements Procedure {
    readonly methodId = "diagnostics.correlation_test";
    readonly paramTypes: {
        readonly method: "enum";
        readonly n_permutations: "int";
        readonly seed: "int";
    };
    constructor(params?: CorrelationTestParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of EnergyDistance; unset values take the native defaults. */
export interface EnergyDistanceParams {
    /** Default 999. */
    n_permutations?: number;
    /** Optional: unset by default. */
    seed?: number;
    /** Default "none". */
    preset?: "none" | "energy";
}
/** Native `diagnostics.energy_distance` (generic). Required inputs: groups. */
export declare class EnergyDistance extends NativeProcedure implements Procedure {
    readonly methodId = "diagnostics.energy_distance";
    readonly paramTypes: {
        readonly n_permutations: "int";
        readonly seed: "int";
        readonly preset: "enum";
    };
    constructor(params?: EnergyDistanceParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of FactorAssociationExact; unset values take the native defaults. */
export interface FactorAssociationExactParams {
    /** Default false. */
    categorical?: boolean;
    /** Default 1000000. */
    max_arrangements?: number;
}
/** Native `diagnostics.factor_association_exact` (generic). Required inputs: y, labels. */
export declare class FactorAssociationExact extends NativeProcedure implements Procedure {
    readonly methodId = "diagnostics.factor_association_exact";
    readonly paramTypes: {
        readonly categorical: "bool";
        readonly max_arrangements: "int";
    };
    constructor(params?: FactorAssociationExactParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of GroupMeans; unset values take the native defaults. */
export interface GroupMeansParams {
}
/** Native `diagnostics.group_means` (generic). Required inputs: groups. */
export declare class GroupMeans extends NativeProcedure implements Procedure {
    readonly methodId = "diagnostics.group_means";
    readonly paramTypes: {};
    constructor(params?: GroupMeansParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of Hdbscan; unset values take the native defaults. */
export interface HdbscanParams {
    /** Default 5. */
    min_cluster_size?: number;
    /** Optional: unset by default. */
    min_samples?: number;
    /** Default "eom". */
    selection_method?: "eom" | "leaf";
    /** Default false. */
    allow_single_cluster?: boolean;
    /** Default true. */
    count_self?: boolean;
    /** Default "none". */
    preset?: "none" | "hdbscan_generic";
}
/** Native `diagnostics.hdbscan` (generic). */
export declare class Hdbscan extends NativeProcedure implements Procedure {
    readonly methodId = "diagnostics.hdbscan";
    readonly paramTypes: {
        readonly min_cluster_size: "int";
        readonly min_samples: "int";
        readonly selection_method: "enum";
        readonly allow_single_cluster: "bool";
        readonly count_self: "bool";
        readonly preset: "enum";
    };
    constructor(params?: HdbscanParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of HolmAdjust; unset values take the native defaults. */
export interface HolmAdjustParams {
}
/** Native `diagnostics.holm_adjust` (generic). */
export declare class HolmAdjust extends NativeProcedure implements Procedure {
    readonly methodId = "diagnostics.holm_adjust";
    readonly paramTypes: {};
    constructor(params?: HolmAdjustParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of LinearSumAssignment; unset values take the native defaults. */
export interface LinearSumAssignmentParams {
    /** Default false. */
    maximize?: boolean;
}
/** Native `diagnostics.linear_sum_assignment` (generic). */
export declare class LinearSumAssignment extends NativeProcedure implements Procedure {
    readonly methodId = "diagnostics.linear_sum_assignment";
    readonly paramTypes: {
        readonly maximize: "bool";
    };
    constructor(params?: LinearSumAssignmentParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of LocalDensity; unset values take the native defaults. */
export interface LocalDensityParams {
    /** Default []. */
    valid_mask?: number[];
    /** Default "training". */
    mode?: "training" | "novelty";
    /** Default 20. */
    n_neighbors?: number;
    /** Default "k_distance". */
    neighbourhood?: "k_distance" | "exactly_k";
    /** Default 0. */
    density_offset?: number;
    /** Default "none". */
    preset?: "none" | "sklearn";
}
/** Native `diagnostics.local_density` (generic). */
export declare class LocalDensity extends NativeProcedure implements Procedure {
    readonly methodId = "diagnostics.local_density";
    readonly paramTypes: {
        readonly valid_mask: "int_array";
        readonly mode: "enum";
        readonly n_neighbors: "int";
        readonly neighbourhood: "enum";
        readonly density_offset: "double";
        readonly preset: "enum";
    };
    constructor(params?: LocalDensityParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of ModelSelection; unset values take the native defaults. */
export interface ModelSelectionParams {
}
/** Native `diagnostics.model_selection` (generic). */
export declare class ModelSelection extends NativeProcedure implements Procedure {
    readonly methodId = "diagnostics.model_selection";
    readonly paramTypes: {};
    constructor(params?: ModelSelectionParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of PairedBootstrap; unset values take the native defaults. */
export interface PairedBootstrapParams {
    /** Default "mean_score". */
    metric?: "mean_score" | "rmse" | "mae" | "r2" | "accuracy";
    /** Default "bca". */
    interval?: "bca" | "percentile" | "basic";
    /** Default 0.95. */
    confidence?: number;
    /** Default 9999. */
    n_resamples?: number;
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `diagnostics.paired_bootstrap` (generic). */
export declare class PairedBootstrap extends NativeProcedure implements Procedure {
    readonly methodId = "diagnostics.paired_bootstrap";
    readonly paramTypes: {
        readonly metric: "enum";
        readonly interval: "enum";
        readonly confidence: "double";
        readonly n_resamples: "int";
        readonly seed: "int";
    };
    constructor(params?: PairedBootstrapParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of PCAMonitor; unset values take the native defaults. */
export interface PCAMonitorParams {
    /** Default 5. */
    max_components?: number;
    /** Default 5. */
    n_folds?: number;
    /** Default 0.05. */
    alpha?: number;
}
/** Native `diagnostics.pca_monitor` (generic). Required inputs: target_domain. */
export declare class PCAMonitor extends NativeProcedure implements Procedure {
    readonly methodId = "diagnostics.pca_monitor";
    readonly paramTypes: {
        readonly max_components: "int";
        readonly n_folds: "int";
        readonly alpha: "double";
    };
    constructor(params?: PCAMonitorParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of PCAReferenceQc; unset values take the native defaults. */
export interface PCAReferenceQcParams {
    /** Default []. */
    valid_mask?: number[];
    /** Default 5. */
    n_components?: number;
}
/** Native `diagnostics.pca_reference_qc` (generic). Required inputs: target_domain. */
export declare class PCAReferenceQc extends NativeProcedure implements Procedure {
    readonly methodId = "diagnostics.pca_reference_qc";
    readonly paramTypes: {
        readonly valid_mask: "int_array";
        readonly n_components: "int";
    };
    constructor(params?: PCAReferenceQcParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of Permanova; unset values take the native defaults. */
export interface PermanovaParams {
    /** Default "unrestricted". */
    scheme?: "unrestricted" | "stratified" | "freedman_lane";
    /** Default 999. */
    n_permutations?: number;
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `diagnostics.permanova` (generic). Required inputs: labels. */
export declare class Permanova extends NativeProcedure implements Procedure {
    readonly methodId = "diagnostics.permanova";
    readonly paramTypes: {
        readonly scheme: "enum";
        readonly n_permutations: "int";
        readonly seed: "int";
    };
    constructor(params?: PermanovaParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of Permdisp; unset values take the native defaults. */
export interface PermdispParams {
    /** Default 999. */
    n_permutations?: number;
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `diagnostics.permdisp` (generic). Required inputs: groups. */
export declare class Permdisp extends NativeProcedure implements Procedure {
    readonly methodId = "diagnostics.permdisp";
    readonly paramTypes: {
        readonly n_permutations: "int";
        readonly seed: "int";
    };
    constructor(params?: PermdispParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of PLSDiagnostics; unset values take the native defaults. */
export interface PLSDiagnosticsParams {
    /** Default 2. */
    n_components?: number;
    /** Default true. */
    center_x?: boolean;
    /** Default true. */
    scale_x?: boolean;
    /** Default true. */
    center_y?: boolean;
    /** Default true. */
    scale_y?: boolean;
    /** Default "centered_variance". */
    score_scale?: "centered_variance" | "uncentered_second_moment";
    /** Default "calibration". */
    residual_scale?: "calibration" | "orthogonal_distance";
}
/** Native `diagnostics.pls_diagnostics` (generic). Required inputs: y. */
export declare class PLSDiagnostics extends NativeProcedure implements Procedure {
    readonly methodId = "diagnostics.pls_diagnostics";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly center_x: "bool";
        readonly scale_x: "bool";
        readonly center_y: "bool";
        readonly scale_y: "bool";
        readonly score_scale: "enum";
        readonly residual_scale: "enum";
    };
    constructor(params?: PLSDiagnosticsParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of PLSMonitoring; unset values take the native defaults. */
export interface PLSMonitoringParams {
    /** Default 2. */
    n_components?: number;
    /** Default true. */
    center_x?: boolean;
    /** Default true. */
    scale_x?: boolean;
    /** Default true. */
    center_y?: boolean;
    /** Default true. */
    scale_y?: boolean;
    /** Default 0.05. */
    alpha?: number;
    /** Default "centered_variance". */
    score_scale?: "centered_variance" | "uncentered_second_moment";
    /** Default "empirical". */
    limit_type?: "empirical" | "ddmoments" | "chisq" | "ddrobust" | "jm";
}
/** Native `diagnostics.pls_monitoring` (generic). Required inputs: y, target_domain. */
export declare class PLSMonitoring extends NativeProcedure implements Procedure {
    readonly methodId = "diagnostics.pls_monitoring";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly center_x: "bool";
        readonly scale_x: "bool";
        readonly center_y: "bool";
        readonly scale_y: "bool";
        readonly alpha: "double";
        readonly score_scale: "enum";
        readonly limit_type: "enum";
    };
    constructor(params?: PLSMonitoringParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of PreflightFactorAssociation; unset values take the native defaults. */
export interface PreflightFactorAssociationParams {
    /** Default false. */
    categorical?: boolean;
    /** Default 0. */
    n_permutations?: number;
    /** Default 0. */
    seed?: number;
}
/** Native `diagnostics.preflight_factor_association` (generic). Required inputs: y, labels. */
export declare class PreflightFactorAssociation extends NativeProcedure implements Procedure {
    readonly methodId = "diagnostics.preflight_factor_association";
    readonly paramTypes: {
        readonly categorical: "bool";
        readonly n_permutations: "int";
        readonly seed: "int";
    };
    constructor(params?: PreflightFactorAssociationParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of PreflightNoiseProxy; unset values take the native defaults. */
export interface PreflightNoiseProxyParams {
    /** Default []. */
    valid_mask?: number[];
    /** Required. */
    window_length?: number;
    /** Required. */
    polyorder?: number;
}
/** Native `diagnostics.preflight_noise_proxy` (generic). */
export declare class PreflightNoiseProxy extends NativeProcedure implements Procedure {
    readonly methodId = "diagnostics.preflight_noise_proxy";
    readonly paramTypes: {
        readonly valid_mask: "int_array";
        readonly window_length: "int";
        readonly polyorder: "int";
    };
    constructor(params?: PreflightNoiseProxyParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of PreflightPCA; unset values take the native defaults. */
export interface PreflightPCAParams {
    /** Default 2. */
    n_components?: number;
}
/** Native `diagnostics.preflight_pca` (generic). */
export declare class PreflightPCA extends NativeProcedure implements Procedure {
    readonly methodId = "diagnostics.preflight_pca";
    readonly paramTypes: {
        readonly n_components: "int";
    };
    constructor(params?: PreflightPCAParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of PreflightRepeatability; unset values take the native defaults. */
export interface PreflightRepeatabilityParams {
    /** Default []. */
    valid_mask?: number[];
}
/** Native `diagnostics.preflight_repeatability` (generic). Required inputs: groups. */
export declare class PreflightRepeatability extends NativeProcedure implements Procedure {
    readonly methodId = "diagnostics.preflight_repeatability";
    readonly paramTypes: {
        readonly valid_mask: "int_array";
    };
    constructor(params?: PreflightRepeatabilityParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of PreflightSNV; unset values take the native defaults. */
export interface PreflightSNVParams {
}
/** Native `diagnostics.preflight_snv` (generic). */
export declare class PreflightSNV extends NativeProcedure implements Procedure {
    readonly methodId = "diagnostics.preflight_snv";
    readonly paramTypes: {};
    constructor(params?: PreflightSNVParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of RegressionMetrics; unset values take the native defaults. */
export interface RegressionMetricsParams {
    /** Default "standard". */
    conventions?: "standard" | "extended" | "descriptive";
}
/** Native `diagnostics.regression_metrics` (generic). Required inputs: y. */
export declare class RegressionMetrics extends NativeProcedure implements Procedure {
    readonly methodId = "diagnostics.regression_metrics";
    readonly paramTypes: {
        readonly conventions: "enum";
    };
    constructor(params?: RegressionMetricsParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of RegressionScores; unset values take the native defaults. */
export interface RegressionScoresParams {
    /** Default "finite". */
    constant_target?: "finite" | "ieee" | "undefined";
}
/** Native `diagnostics.regression_scores` (generic). Required inputs: y. */
export declare class RegressionScores extends NativeProcedure implements Procedure {
    readonly methodId = "diagnostics.regression_scores";
    readonly paramTypes: {
        readonly constant_target: "enum";
    };
    constructor(params?: RegressionScoresParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of SpectralEventsQc; unset values take the native defaults. */
export interface SpectralEventsQcParams {
    /** Default []. */
    valid_mask?: number[];
    /** Default "index". */
    axis_basis?: "index" | "physical";
    /** Default []. */
    axis_values?: number[];
    /** Default 8. */
    outlier_threshold?: number;
    /** Optional: unset by default. */
    clip_lower?: number;
    /** Optional: unset by default. */
    clip_upper?: number;
    /** Default 0. */
    clip_tolerance?: number;
}
/** Native `diagnostics.spectral_events_qc` (generic). */
export declare class SpectralEventsQc extends NativeProcedure implements Procedure {
    readonly methodId = "diagnostics.spectral_events_qc";
    readonly paramTypes: {
        readonly valid_mask: "int_array";
        readonly axis_basis: "enum";
        readonly axis_values: "double_array";
        readonly outlier_threshold: "double";
        readonly clip_lower: "double";
        readonly clip_upper: "double";
        readonly clip_tolerance: "double";
    };
    constructor(params?: SpectralEventsQcParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of SpectralNoiseProxy; unset values take the native defaults. */
export interface SpectralNoiseProxyParams {
    /** Default []. */
    valid_mask?: number[];
}
/** Native `diagnostics.spectral_noise_proxy` (generic). */
export declare class SpectralNoiseProxy extends NativeProcedure implements Procedure {
    readonly methodId = "diagnostics.spectral_noise_proxy";
    readonly paramTypes: {
        readonly valid_mask: "int_array";
    };
    constructor(params?: SpectralNoiseProxyParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of SpectralPopulationEventsQc; unset values take the native defaults. */
export interface SpectralPopulationEventsQcParams {
    /** Default []. */
    valid_mask?: number[];
    /** Default "index". */
    axis_basis?: "index" | "physical";
    /** Default []. */
    axis_values?: number[];
    /** Default 8. */
    outlier_threshold?: number;
    /** Default 5. */
    min_spectra?: number;
}
/** Native `diagnostics.spectral_population_events_qc` (generic). */
export declare class SpectralPopulationEventsQc extends NativeProcedure implements Procedure {
    readonly methodId = "diagnostics.spectral_population_events_qc";
    readonly paramTypes: {
        readonly valid_mask: "int_array";
        readonly axis_basis: "enum";
        readonly axis_values: "double_array";
        readonly outlier_threshold: "double";
        readonly min_spectra: "int";
    };
    constructor(params?: SpectralPopulationEventsQcParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of SpectralReferenceQc; unset values take the native defaults. */
export interface SpectralReferenceQcParams {
    /** Default []. */
    valid_mask?: number[];
    /** Default "dataset_mean". */
    reference_mode?: "dataset_mean" | "supplied";
    /** Default []. */
    reference_valid_mask?: number[];
}
/** Native `diagnostics.spectral_reference_qc` (generic). */
export declare class SpectralReferenceQc extends NativeProcedure implements Procedure {
    readonly methodId = "diagnostics.spectral_reference_qc";
    readonly paramTypes: {
        readonly valid_mask: "int_array";
        readonly reference_mode: "enum";
        readonly reference_valid_mask: "int_array";
    };
    constructor(params?: SpectralReferenceQcParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of VarianceComponents; unset values take the native defaults. */
export interface VarianceComponentsParams {
    /** Default []. */
    valid_mask?: number[];
    /** Optional: unset by default. */
    within_sd_confidence?: number;
}
/** Native `diagnostics.variance_components` (generic). Required inputs: groups. */
export declare class VarianceComponents extends NativeProcedure implements Procedure {
    readonly methodId = "diagnostics.variance_components";
    readonly paramTypes: {
        readonly valid_mask: "int_array";
        readonly within_sd_confidence: "double";
    };
    constructor(params?: VarianceComponentsParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of Composite; unset values take the native defaults. */
export interface CompositeParams {
    /** Default "any". */
    mode?: "any" | "all";
    /** Default true. */
    with_leverage?: boolean;
    /** Default "hat". */
    leverage_method?: "hat" | "pca";
    /** Default 2. */
    leverage_threshold_multiplier?: number;
    /** Optional: unset by default. */
    leverage_absolute_threshold?: number;
    /** Default 0. */
    leverage_n_components?: number;
    /** Default true. */
    leverage_center?: boolean;
    /** Default true. */
    with_quality?: boolean;
    /** Default 0.1. */
    quality_max_nan_ratio?: number;
    /** Default 0.5. */
    quality_max_zero_ratio?: number;
    /** Default 1e-08. */
    quality_min_variance?: number;
    /** Optional: unset by default. */
    quality_max_value?: number;
    /** Optional: unset by default. */
    quality_min_value?: number;
    /** Default true. */
    quality_check_inf?: boolean;
}
/** Native `filters.composite` (sample_filter). */
export declare class Composite extends NativeEstimator implements SampleFilter {
    readonly methodId = "filters.composite";
    readonly paramTypes: {
        readonly mode: "enum";
        readonly with_leverage: "bool";
        readonly leverage_method: "enum";
        readonly leverage_threshold_multiplier: "double";
        readonly leverage_absolute_threshold: "double";
        readonly leverage_n_components: "int";
        readonly leverage_center: "bool";
        readonly with_quality: "bool";
        readonly quality_max_nan_ratio: "double";
        readonly quality_max_zero_ratio: "double";
        readonly quality_min_variance: "double";
        readonly quality_max_value: "double";
        readonly quality_min_value: "double";
        readonly quality_check_inf: "bool";
    };
    constructor(params?: CompositeParams);
    getMask(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>): boolean[];
}
/** Parameters of CorrelationFilter; unset values take the native defaults. */
export interface CorrelationFilterParams {
    /** Default 0. */
    threshold?: number;
    /** Default -1. */
    top_k?: number;
}
/** Native `filters.correlation` (selector). */
export declare class CorrelationFilter extends NativeEstimator implements Selector {
    readonly methodId = "filters.correlation";
    readonly paramTypes: {
        readonly threshold: "double";
        readonly top_k: "int";
    };
    constructor(params?: CorrelationFilterParams);
    transform(X: Matrix): Matrix;
    selectedIndices(): number[];
}
/** Parameters of HighLeverageFilter; unset values take the native defaults. */
export interface HighLeverageFilterParams {
    /** Default "hat". */
    method?: "hat" | "pca";
    /** Default 2. */
    threshold_multiplier?: number;
    /** Optional: unset by default. */
    absolute_threshold?: number;
    /** Default 0. */
    n_components?: number;
    /** Default true. */
    center?: boolean;
}
/** Native `filters.high_leverage` (sample_filter). */
export declare class HighLeverageFilter extends NativeEstimator implements SampleFilter {
    readonly methodId = "filters.high_leverage";
    readonly paramTypes: {
        readonly method: "enum";
        readonly threshold_multiplier: "double";
        readonly absolute_threshold: "double";
        readonly n_components: "int";
        readonly center: "bool";
    };
    constructor(params?: HighLeverageFilterParams);
    getMask(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>): boolean[];
}
/** Parameters of SpectralQualityFilter; unset values take the native defaults. */
export interface SpectralQualityFilterParams {
    /** Default 0.1. */
    max_nan_ratio?: number;
    /** Default 0.5. */
    max_zero_ratio?: number;
    /** Default 1e-08. */
    min_variance?: number;
    /** Optional: unset by default. */
    max_value?: number;
    /** Optional: unset by default. */
    min_value?: number;
    /** Default true. */
    check_inf?: boolean;
    /** Default false. */
    diagnostics?: boolean;
}
/** Native `filters.spectral_quality` (sample_filter). */
export declare class SpectralQualityFilter extends NativeEstimator implements SampleFilter {
    readonly methodId = "filters.spectral_quality";
    readonly paramTypes: {
        readonly max_nan_ratio: "double";
        readonly max_zero_ratio: "double";
        readonly min_variance: "double";
        readonly max_value: "double";
        readonly min_value: "double";
        readonly check_inf: "bool";
        readonly diagnostics: "bool";
    };
    constructor(params?: SpectralQualityFilterParams);
    getMask(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>): boolean[];
}
/** Parameters of VarianceFilter; unset values take the native defaults. */
export interface VarianceFilterParams {
    /** Default 0. */
    threshold?: number;
    /** Default -1. */
    top_k?: number;
}
/** Native `filters.variance` (selector). */
export declare class VarianceFilter extends NativeEstimator implements Selector {
    readonly methodId = "filters.variance";
    readonly paramTypes: {
        readonly threshold: "double";
        readonly top_k: "int";
    };
    constructor(params?: VarianceFilterParams);
    transform(X: Matrix): Matrix;
    selectedIndices(): number[];
}
/** Parameters of XOutlierFilter; unset values take the native defaults. */
export interface XOutlierFilterParams {
    /** Default "mahalanobis". */
    method?: "mahalanobis" | "robust_mahalanobis" | "pca_residual" | "pca_leverage" | "isolation_forest" | "lof";
    /** Optional: unset by default. */
    threshold?: number;
    /** Default 0. */
    n_components?: number;
    /** Default 0.1. */
    contamination?: number;
    /** Optional: unset by default. */
    seed?: number;
    /** Default 100. */
    n_estimators?: number;
    /** Default 256. */
    max_samples?: number;
    /** Default "paper". */
    mcd_schedule?: "paper" | "partition_500" | "refine_all";
    /** Default "elemental". */
    mcd_start?: "elemental" | "random_subset";
    /** Default "floor". */
    mcd_h_rounding?: "floor" | "ceiling";
    /** Default 0. */
    mcd_raw_ddof?: number;
    /** Default "subspace". */
    mcd_exact_fit_support?: "subspace" | "subset";
    /** Default false. */
    mcd_correct_trivial_fits?: boolean;
    /** Default "median". */
    mcd_raw_consistency?: "median" | "normal";
    /** Default "inclusive". */
    mcd_cutoff?: "inclusive" | "strict";
    /** Default 1. */
    mcd_reweight_ddof?: number;
    /** Default "none". */
    mcd_reweight_consistency?: "none" | "normal" | "normal_if_trimmed";
    /** Default "permutations". */
    mcd_input?: "permutations" | "initial_supports" | "raw_support" | "initial_estimates";
    /** Default 0. */
    mcd_h?: number;
    /** Optional: unset by default. */
    mcd_support_fraction?: number;
    /** Default 0.5. */
    mcd_alpha?: number;
    /** Default 500. */
    mcd_nsamp?: number;
    /** Default 0. */
    mcd_max_c_steps?: number;
    /** Default 300. */
    mcd_nmini?: number;
    /** Default 5. */
    mcd_kmini?: number;
    /** Default false. */
    mcd_assume_centered?: boolean;
    /** Default false. */
    mcd_finite_sample_correction?: boolean;
    /** Default "k_distance". */
    lof_neighbourhood?: "k_distance" | "exactly_k";
    /** Default 20. */
    lof_n_neighbors?: number;
    /** Default 0. */
    lof_density_offset?: number;
    /** Default false. */
    diagnostics?: boolean;
    /** Default "none". */
    preset?: "none" | "sklearn_1_9" | "robustbase_0_99" | "robustbase_0_99_det";
}
/** Native `filters.x_outlier` (sample_filter). */
export declare class XOutlierFilter extends NativeEstimator implements SampleFilter {
    readonly methodId = "filters.x_outlier";
    readonly paramTypes: {
        readonly method: "enum";
        readonly threshold: "double";
        readonly n_components: "int";
        readonly contamination: "double";
        readonly seed: "int";
        readonly n_estimators: "int";
        readonly max_samples: "int";
        readonly mcd_schedule: "enum";
        readonly mcd_start: "enum";
        readonly mcd_h_rounding: "enum";
        readonly mcd_raw_ddof: "int";
        readonly mcd_exact_fit_support: "enum";
        readonly mcd_correct_trivial_fits: "bool";
        readonly mcd_raw_consistency: "enum";
        readonly mcd_cutoff: "enum";
        readonly mcd_reweight_ddof: "int";
        readonly mcd_reweight_consistency: "enum";
        readonly mcd_input: "enum";
        readonly mcd_h: "int";
        readonly mcd_support_fraction: "double";
        readonly mcd_alpha: "double";
        readonly mcd_nsamp: "int";
        readonly mcd_max_c_steps: "int";
        readonly mcd_nmini: "int";
        readonly mcd_kmini: "int";
        readonly mcd_assume_centered: "bool";
        readonly mcd_finite_sample_correction: "bool";
        readonly lof_neighbourhood: "enum";
        readonly lof_n_neighbors: "int";
        readonly lof_density_offset: "double";
        readonly diagnostics: "bool";
        readonly preset: "enum";
    };
    constructor(params?: XOutlierFilterParams);
    getMask(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>): boolean[];
}
/** Parameters of YOutlierFilter; unset values take the native defaults. */
export interface YOutlierFilterParams {
    /** Default "iqr". */
    method?: "iqr" | "zscore" | "percentile" | "mad";
    /** Default 0. */
    threshold?: number;
    /** Default 1. */
    lower_percentile?: number;
    /** Default 99. */
    upper_percentile?: number;
    /** Default false. */
    diagnostics?: boolean;
    /** Default "none". */
    preset?: "none" | "feature_engine_1_9";
}
/** Native `filters.y_outlier` (sample_filter). */
export declare class YOutlierFilter extends NativeEstimator implements SampleFilter {
    readonly methodId = "filters.y_outlier";
    readonly paramTypes: {
        readonly method: "enum";
        readonly threshold: "double";
        readonly lower_percentile: "double";
        readonly upper_percentile: "double";
        readonly diagnostics: "bool";
        readonly preset: "enum";
    };
    constructor(params?: YOutlierFilterParams);
    getMask(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>): boolean[];
}
/** Parameters of NormalizeLoss; unset values take the native defaults. */
export interface NormalizeLossParams {
}
/** Native `model_selection.normalize_loss` (generic). Required inputs: y. */
export declare class NormalizeLoss extends NativeProcedure implements Procedure {
    readonly methodId = "model_selection.normalize_loss";
    readonly paramTypes: {};
    constructor(params?: NormalizeLossParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of Ranking; unset values take the native defaults. */
export interface RankingParams {
    /** Default "average_rank". */
    method?: "average_rank" | "elo" | "bradley_terry" | "trueskill_1v1" | "weng_lin_bradley_terry";
    /** Default false. */
    higher_is_better?: boolean;
    /** Default 0. */
    tie_tolerance?: number;
    /** Default 25. */
    initial_mean?: number;
    /** Default 32. */
    k_factor?: number;
    /** Default 400. */
    elo_scale?: number;
    /** Default 8.333333333333334. */
    prior_sigma?: number;
    /** Default 4.166666666666667. */
    beta?: number;
    /** Default 0. */
    dynamics?: number;
    /** Default 0.740466587452148. */
    draw_margin?: number;
    /** Default 1. */
    regularization?: number;
    /** Default 1e-08. */
    convergence_tolerance?: number;
    /** Default 10000. */
    max_iterations?: number;
}
/** Native `model_selection.ranking` (generic). */
export declare class Ranking extends NativeProcedure implements Procedure {
    readonly methodId = "model_selection.ranking";
    readonly paramTypes: {
        readonly method: "enum";
        readonly higher_is_better: "bool";
        readonly tie_tolerance: "double";
        readonly initial_mean: "double";
        readonly k_factor: "double";
        readonly elo_scale: "double";
        readonly prior_sigma: "double";
        readonly beta: "double";
        readonly dynamics: "double";
        readonly draw_margin: "double";
        readonly regularization: "double";
        readonly convergence_tolerance: "double";
        readonly max_iterations: "int";
    };
    constructor(params?: RankingParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of RelativeGain; unset values take the native defaults. */
export interface RelativeGainParams {
}
/** Native `model_selection.relative_gain` (generic). */
export declare class RelativeGain extends NativeProcedure implements Procedure {
    readonly methodId = "model_selection.relative_gain";
    readonly paramTypes: {};
    constructor(params?: RelativeGainParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of OPLSDA; unset values take the native defaults. */
export interface OPLSDAParams {
    /** Default 2. */
    n_components?: number;
    /** Default 1. */
    pls_components?: number;
    /** Default true. */
    scale_x?: boolean;
    /** Default true. */
    scale_y?: boolean;
}
/** Native `models.classification.opls_da` (classifier). Required fit inputs: labels. */
export declare class OPLSDA extends NativeEstimator implements Classifier {
    readonly methodId = "models.classification.opls_da";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly pls_components: "int";
        readonly scale_x: "bool";
        readonly scale_y: "bool";
    };
    protected readonly labelTarget = true;
    constructor(params?: OPLSDAParams);
    decisionFunction(X: Matrix): Matrix;
    predictLabels(X: Matrix): number[];
    classes(): number[];
}
/** Parameters of PLSDA; unset values take the native defaults. */
export interface PLSDAParams {
    /** Default 2. */
    n_components?: number;
    /** Default true. */
    scale_x?: boolean;
    /** Default true. */
    scale_y?: boolean;
}
/** Native `models.classification.pls_da` (classifier). Required fit inputs: labels. */
export declare class PLSDA extends NativeEstimator implements Classifier {
    readonly methodId = "models.classification.pls_da";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly scale_x: "bool";
        readonly scale_y: "bool";
    };
    protected readonly labelTarget = true;
    constructor(params?: PLSDAParams);
    decisionFunction(X: Matrix): Matrix;
    predictLabels(X: Matrix): number[];
    classes(): number[];
}
/** Parameters of PLSLDA; unset values take the native defaults. */
export interface PLSLDAParams {
    /** Default 2. */
    n_components?: number;
    /** Default "simpls". */
    solver?: "simpls" | "pls2";
    /** Default "none". */
    preset?: "none" | "rchemo";
}
/** Native `models.classification.pls_lda` (classifier). Required fit inputs: labels. */
export declare class PLSLDA extends NativeEstimator implements Classifier {
    readonly methodId = "models.classification.pls_lda";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly solver: "enum";
        readonly preset: "enum";
    };
    protected readonly labelTarget = true;
    constructor(params?: PLSLDAParams);
    decisionFunction(X: Matrix): Matrix;
    predictLabels(X: Matrix): number[];
    classes(): number[];
}
/** Parameters of PLSLogistic; unset values take the native defaults. */
export interface PLSLogisticParams {
    /** Default 2. */
    n_components?: number;
    /** Default 500. */
    max_iter?: number;
}
/** Native `models.classification.pls_logistic` (classifier). Required fit inputs: labels. */
export declare class PLSLogistic extends NativeEstimator implements ProbabilisticClassifier {
    readonly methodId = "models.classification.pls_logistic";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly max_iter: "int";
    };
    protected readonly labelTarget = true;
    constructor(params?: PLSLogisticParams);
    decisionFunction(X: Matrix): Matrix;
    predictLabels(X: Matrix): number[];
    classes(): number[];
    predictProba(X: Matrix): Matrix;
}
/** Parameters of PLSQDA; unset values take the native defaults. */
export interface PLSQDAParams {
    /** Default 2. */
    n_components?: number;
    /** Default "simpls". */
    solver?: "simpls" | "pls2";
    /** Default "none". */
    preset?: "none" | "rchemo";
}
/** Native `models.classification.pls_qda` (classifier). Required fit inputs: labels. */
export declare class PLSQDA extends NativeEstimator implements ProbabilisticClassifier {
    readonly methodId = "models.classification.pls_qda";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly solver: "enum";
        readonly preset: "enum";
    };
    protected readonly labelTarget = true;
    constructor(params?: PLSQDAParams);
    decisionFunction(X: Matrix): Matrix;
    predictLabels(X: Matrix): number[];
    classes(): number[];
    predictProba(X: Matrix): Matrix;
}
/** Parameters of BaggingPLS; unset values take the native defaults. */
export interface BaggingPLSParams {
    /** Default 2. */
    n_components?: number;
    /** Default 50. */
    n_estimators?: number;
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `models.ensembles.bagging_pls` (regressor). */
export declare class BaggingPLS extends NativeEstimator implements Regressor {
    readonly methodId = "models.ensembles.bagging_pls";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly n_estimators: "int";
        readonly seed: "int";
    };
    constructor(params?: BaggingPLSParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of BoostingPLS; unset values take the native defaults. */
export interface BoostingPLSParams {
    /** Default 2. */
    n_components?: number;
    /** Default 50. */
    n_estimators?: number;
    /** Default 0.1. */
    learning_rate?: number;
}
/** Native `models.ensembles.boosting_pls` (regressor). */
export declare class BoostingPLS extends NativeEstimator implements Regressor {
    readonly methodId = "models.ensembles.boosting_pls";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly n_estimators: "int";
        readonly learning_rate: "double";
    };
    constructor(params?: BoostingPLSParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of ComponentwiseBoosting; unset values take the native defaults. */
export interface ComponentwiseBoostingParams {
    /** Default "center". */
    constant_feature?: "center" | "intercept";
    /** Default "exact". */
    zero_scale?: "exact" | "unit";
    /** Default true. */
    center?: boolean;
    /** Default 0.1. */
    nu?: number;
    /** Default 100. */
    mstop?: number;
    /** Default []. */
    offset?: number[];
    /** Default "none". */
    preset?: "none" | "mboost";
}
/** Native `models.ensembles.componentwise_boosting` (regressor). */
export declare class ComponentwiseBoosting extends NativeEstimator implements Regressor {
    readonly methodId = "models.ensembles.componentwise_boosting";
    readonly paramTypes: {
        readonly constant_feature: "enum";
        readonly zero_scale: "enum";
        readonly center: "bool";
        readonly nu: "double";
        readonly mstop: "int";
        readonly offset: "double_array";
        readonly preset: "enum";
    };
    constructor(params?: ComponentwiseBoostingParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of RandomSubspacePLS; unset values take the native defaults. */
export interface RandomSubspacePLSParams {
    /** Default 2. */
    n_components?: number;
    /** Default 50. */
    n_estimators?: number;
    /** Default 0. */
    features_per_subspace?: number;
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `models.ensembles.random_subspace_pls` (regressor). */
export declare class RandomSubspacePLS extends NativeEstimator implements Regressor {
    readonly methodId = "models.ensembles.random_subspace_pls";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly n_estimators: "int";
        readonly features_per_subspace: "int";
        readonly seed: "int";
    };
    constructor(params?: RandomSubspacePLSParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of PLSCox; unset values take the native defaults. */
export interface PLSCoxParams {
    /** Default 2. */
    n_components?: number;
    /** Default 50. */
    max_iter?: number;
    /** Default 1e-10. */
    tol?: number;
}
/** Native `models.heads.pls_cox` (regressor). */
export declare class PLSCox extends NativeEstimator implements Regressor {
    readonly methodId = "models.heads.pls_cox";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly max_iter: "int";
        readonly tol: "double";
    };
    constructor(params?: PLSCoxParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of PLSGLM; unset values take the native defaults. */
export interface PLSGLMParams {
    /** Default 2. */
    n_components?: number;
    /** Default "gaussian". */
    family?: "gaussian" | "poisson" | "binomial";
    /** Default 25. */
    max_iter?: number;
    /** Default 1e-08. */
    tol?: number;
}
/** Native `models.heads.pls_glm` (regressor). */
export declare class PLSGLM extends NativeEstimator implements Regressor {
    readonly methodId = "models.heads.pls_glm";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly family: "enum";
        readonly max_iter: "int";
        readonly tol: "double";
    };
    constructor(params?: PLSGLMParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of LocalRidge; unset values take the native defaults. */
export interface LocalRidgeParams {
    /** Default 50. */
    k?: number;
    /** Default 1. */
    alpha?: number;
    /** Default 1. */
    local_weight_beta?: number;
}
/** Native `models.local.local_ridge` (generic). Required inputs: y, target_domain. */
export declare class LocalRidge extends NativeProcedure implements Procedure {
    readonly methodId = "models.local.local_ridge";
    readonly paramTypes: {
        readonly k: "int";
        readonly alpha: "double";
        readonly local_weight_beta: "double";
    };
    constructor(params?: LocalRidgeParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of LWPLS; unset values take the native defaults. */
export interface LWPLSParams {
    /** Default 2. */
    n_components?: number;
    /** Required. */
    n_neighbors?: number;
    /** Default "weighted". */
    mode?: "weighted" | "knn";
    /** Default 1. */
    lambda_in_similarity?: number;
}
/** Native `models.local.lw_pls` (regressor). */
export declare class LWPLS extends NativeEstimator implements Regressor {
    readonly methodId = "models.local.lw_pls";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly n_neighbors: "int";
        readonly mode: "enum";
        readonly lambda_in_similarity: "double";
    };
    constructor(params?: LWPLSParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of MBPLS; unset values take the native defaults. */
export interface MBPLSParams {
    /** Default 2. */
    n_components?: number;
    /** Default "sqrt_width". */
    block_weighting?: "sqrt_width" | "none" | "sum_squares" | "uniform_inertia";
    /** Default "nipals". */
    solver?: "nipals" | "simpls";
    /** Default 500. */
    max_iter?: number;
    /** Default 1e-06. */
    tol?: number;
    /** Default false. */
    standardize?: boolean;
    /** Default false. */
    scale_y?: boolean;
    /** Default "none". */
    preset?: "none" | "multiblock_0_8_10" | "mbanalysis_2_1_1";
}
/** Native `models.multiblock.mb_pls` (regressor). Required fit inputs: blocks. */
export declare class MBPLS extends NativeEstimator implements Regressor {
    readonly methodId = "models.multiblock.mb_pls";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly block_weighting: "enum";
        readonly solver: "enum";
        readonly max_iter: "int";
        readonly tol: "double";
        readonly standardize: "bool";
        readonly scale_y: "bool";
        readonly preset: "enum";
    };
    constructor(params?: MBPLSParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of MBPLSStandardizedSIMPLS; unset values take the native defaults. */
export interface MBPLSStandardizedSIMPLSParams {
    /** Default 2. */
    n_components?: number;
    /** Default false. */
    scale_y?: boolean;
    /** Default "none". */
    preset?: "none" | "multiblock_0_8_10" | "mbanalysis_2_1_1";
}
/** Native `models.multiblock.mb_pls_standardized_simpls` (regressor). Required fit inputs: blocks. */
export declare class MBPLSStandardizedSIMPLS extends NativeEstimator implements Regressor {
    readonly methodId = "models.multiblock.mb_pls_standardized_simpls";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly scale_y: "bool";
        readonly preset: "enum";
    };
    constructor(params?: MBPLSStandardizedSIMPLSParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of MIRPLS; unset values take the native defaults. */
export interface MIRPLSParams {
    /** Default 2. */
    n_components?: number;
}
/** Native `models.multiblock.mir_pls` (regressor). */
export declare class MIRPLS extends NativeEstimator implements Regressor {
    readonly methodId = "models.multiblock.mir_pls";
    readonly paramTypes: {
        readonly n_components: "int";
    };
    constructor(params?: MIRPLSParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of O2PLS; unset values take the native defaults. */
export interface O2PLSParams {
    /** Default 2. */
    n_predictive?: number;
    /** Default 1. */
    n_x_orthogonal?: number;
    /** Default 1. */
    n_y_orthogonal?: number;
}
/** Native `models.multiblock.o2pls` (regressor). */
export declare class O2PLS extends NativeEstimator implements Regressor {
    readonly methodId = "models.multiblock.o2pls";
    readonly paramTypes: {
        readonly n_predictive: "int";
        readonly n_x_orthogonal: "int";
        readonly n_y_orthogonal: "int";
    };
    constructor(params?: O2PLSParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of OnPLS; unset values take the native defaults. */
export interface OnPLSParams {
    /** Default 1. */
    n_joint?: number;
    /** Required. */
    n_unique_per_block?: number[];
}
/** Native `models.multiblock.on_pls` (transformer). Required fit inputs: blocks. */
export declare class OnPLS extends NativeEstimator implements Transformer {
    readonly methodId = "models.multiblock.on_pls";
    readonly paramTypes: {
        readonly n_joint: "int";
        readonly n_unique_per_block: "int_array";
    };
    constructor(params?: OnPLSParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of ROSA; unset values take the native defaults. */
export interface ROSAParams {
    /** Default 2. */
    n_components?: number;
    /** Default "canonical". */
    weight_rule?: "canonical" | "pls2";
    /** Default "none". */
    preset?: "none" | "multiblock_0_8_10";
}
/** Native `models.multiblock.rosa` (regressor). Required fit inputs: blocks. */
export declare class ROSA extends NativeEstimator implements Regressor {
    readonly methodId = "models.multiblock.rosa";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly weight_rule: "enum";
        readonly preset: "enum";
    };
    constructor(params?: ROSAParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of SOPLS; unset values take the native defaults. */
export interface SOPLSParams {
    /** Required. */
    n_components_per_block?: number[];
    /** Default "none". */
    preset?: "none" | "multiblock_0_8_10";
}
/** Native `models.multiblock.so_pls` (regressor). Required fit inputs: blocks. */
export declare class SOPLS extends NativeEstimator implements Regressor {
    readonly methodId = "models.multiblock.so_pls";
    readonly paramTypes: {
        readonly n_components_per_block: "int_array";
        readonly preset: "enum";
    };
    constructor(params?: SOPLSParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of MultibranchRegressor; unset values take the native defaults. */
export interface MultibranchRegressorParams {
    /** Default []. */
    branch_kinds?: number[];
    /** Default []. */
    branch_shapes?: number[];
    /** Default 4. */
    filters?: number;
    /** Default 5. */
    kernel_size?: number;
    /** Default 2. */
    pool_size?: number;
    /** Default 8. */
    embedding_dim?: number;
    /** Default 8. */
    head_hidden?: number;
    /** Default 100. */
    epochs?: number;
    /** Default 16. */
    batch_size?: number;
    /** Default 0.01. */
    learning_rate?: number;
    /** Default 0.0001. */
    weight_decay?: number;
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `models.neural.multibranch_regressor` (transformer, regressor). */
export declare class MultibranchRegressor extends NativeEstimator implements Regressor, Transformer {
    readonly methodId = "models.neural.multibranch_regressor";
    readonly paramTypes: {
        readonly branch_kinds: "int_array";
        readonly branch_shapes: "int_array";
        readonly filters: "int";
        readonly kernel_size: "int";
        readonly pool_size: "int";
        readonly embedding_dim: "int";
        readonly head_hidden: "int";
        readonly epochs: "int";
        readonly batch_size: "int";
        readonly learning_rate: "double";
        readonly weight_decay: "double";
        readonly seed: "int";
    };
    constructor(params?: MultibranchRegressorParams);
    predict(X: Matrix): Matrix;
    transform(X: Matrix): Matrix;
}
/** Parameters of CPPLS; unset values take the native defaults. */
export interface CPPLSParams {
    /** Default 2. */
    n_components?: number;
    /** Default 0.5. */
    gamma?: number;
    /** Default "none". */
    preset?: "none" | "pls_2_8_5";
}
/** Native `models.pls.cppls` (regressor). */
export declare class CPPLS extends NativeEstimator implements Regressor {
    readonly methodId = "models.pls.cppls";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly gamma: "double";
        readonly preset: "enum";
    };
    constructor(params?: CPPLSParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of DynamicPLS; unset values take the native defaults. */
export interface DynamicPLSParams {
    /** Default 2. */
    n_components?: number;
    /** Default 1. */
    lags?: number;
    /** Default true. */
    scale?: boolean;
    /** Default 1e-12. */
    tol?: number;
    /** Default 1000. */
    max_iter?: number;
}
/** Native `models.pls.dynamic_pls` (generic). Required inputs: y, target_domain. */
export declare class DynamicPLS extends NativeProcedure implements Procedure {
    readonly methodId = "models.pls.dynamic_pls";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly lags: "int";
        readonly scale: "bool";
        readonly tol: "double";
        readonly max_iter: "int";
    };
    constructor(params?: DynamicPLSParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of KernelPLS; unset values take the native defaults. */
export interface KernelPLSParams {
    /** Default 2. */
    n_components?: number;
    /** Default "rbf". */
    kernel?: "linear" | "rbf" | "polynomial" | "sigmoid";
    /** Default 0. */
    gamma?: number;
    /** Default 1. */
    coef0?: number;
    /** Default 3. */
    degree?: number;
    /** Default "double". */
    gram_centering?: "double" | "column";
    /** Default "simpls". */
    solver?: "simpls" | "pls2";
    /** Default false. */
    scale_y?: boolean;
    /** Default "none". */
    preset?: "none" | "rchemo";
}
/** Native `models.pls.kernel` (regressor). */
export declare class KernelPLS extends NativeEstimator implements Regressor {
    readonly methodId = "models.pls.kernel";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly kernel: "enum";
        readonly gamma: "double";
        readonly coef0: "double";
        readonly degree: "int";
        readonly gram_centering: "enum";
        readonly solver: "enum";
        readonly scale_y: "bool";
        readonly preset: "enum";
    };
    constructor(params?: KernelPLSParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of KernelRosipalTrejo; unset values take the native defaults. */
export interface KernelRosipalTrejoParams {
    /** Default 2. */
    n_components?: number;
    /** Default "rbf". */
    kernel?: "linear" | "rbf" | "polynomial";
    /** Default 0. */
    gamma?: number;
    /** Default 1. */
    coef0?: number;
    /** Default 3. */
    degree?: number;
    /** Default "bilateral". */
    deflation?: "bilateral" | "response_only";
}
/** Native `models.pls.kernel_rosipal_trejo` (regressor). */
export declare class KernelRosipalTrejo extends NativeEstimator implements Regressor {
    readonly methodId = "models.pls.kernel_rosipal_trejo";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly kernel: "enum";
        readonly gamma: "double";
        readonly coef0: "double";
        readonly degree: "int";
        readonly deflation: "enum";
    };
    constructor(params?: KernelRosipalTrejoParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of KOPLS; unset values take the native defaults. */
export interface KOPLSParams {
    /** Default 1. */
    n_components?: number;
    /** Default 1. */
    n_orthogonal?: number;
    /** Default "rbf". */
    kernel?: "linear" | "rbf" | "polynomial";
    /** Default 0. */
    gamma?: number;
    /** Default 1. */
    coef0?: number;
    /** Default 3. */
    degree?: number;
    /** Default false. */
    scale_y?: boolean;
}
/** Native `models.pls.kopls` (regressor). */
export declare class KOPLS extends NativeEstimator implements Regressor {
    readonly methodId = "models.pls.kopls";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly n_orthogonal: "int";
        readonly kernel: "enum";
        readonly gamma: "double";
        readonly coef0: "double";
        readonly degree: "int";
        readonly scale_y: "bool";
    };
    constructor(params?: KOPLSParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of OPLS; unset values take the native defaults. */
export interface OPLSParams {
    /** Default 2. */
    n_components?: number;
    /** Default true. */
    center_x?: boolean;
    /** Default true. */
    scale_x?: boolean;
    /** Default true. */
    center_y?: boolean;
    /** Default true. */
    scale_y?: boolean;
    /** Default 1. */
    pls_components?: number;
}
/** Native `models.pls.opls` (transformer, regressor). */
export declare class OPLS extends NativeEstimator implements Regressor, Transformer {
    readonly methodId = "models.pls.opls";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly center_x: "bool";
        readonly scale_x: "bool";
        readonly center_y: "bool";
        readonly scale_y: "bool";
        readonly pls_components: "int";
    };
    constructor(params?: OPLSParams);
    predict(X: Matrix): Matrix;
    transform(X: Matrix): Matrix;
}
/** Parameters of PCR; unset values take the native defaults. */
export interface PCRParams {
    /** Default 2. */
    n_components?: number;
    /** Default true. */
    center_x?: boolean;
    /** Default true. */
    scale_x?: boolean;
    /** Default true. */
    center_y?: boolean;
    /** Default false. */
    scale_y?: boolean;
}
/** Native `models.pls.pcr` (transformer, regressor). */
export declare class PCR extends NativeEstimator implements Regressor, Transformer {
    readonly methodId = "models.pls.pcr";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly center_x: "bool";
        readonly scale_x: "bool";
        readonly center_y: "bool";
        readonly scale_y: "bool";
    };
    constructor(params?: PCRParams);
    predict(X: Matrix): Matrix;
    transform(X: Matrix): Matrix;
}
/** Parameters of PLSCanonical; unset values take the native defaults. */
export interface PLSCanonicalParams {
    /** Default 2. */
    n_components?: number;
    /** Default "nipals". */
    solver?: "nipals" | "svd";
    /** Default true. */
    center_x?: boolean;
    /** Default true. */
    scale_x?: boolean;
    /** Default true. */
    center_y?: boolean;
    /** Default true. */
    scale_y?: boolean;
    /** Default 500. */
    max_iter?: number;
    /** Default 1e-06. */
    tol?: number;
}
/** Native `models.pls.pls_canonical` (transformer, regressor). */
export declare class PLSCanonical extends NativeEstimator implements Regressor, Transformer {
    readonly methodId = "models.pls.pls_canonical";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly solver: "enum";
        readonly center_x: "bool";
        readonly scale_x: "bool";
        readonly center_y: "bool";
        readonly scale_y: "bool";
        readonly max_iter: "int";
        readonly tol: "double";
    };
    constructor(params?: PLSCanonicalParams);
    predict(X: Matrix): Matrix;
    transform(X: Matrix): Matrix;
}
/** Parameters of SimplePLS; unset values take the native defaults. */
export interface SimplePLSParams {
    /** Default 2. */
    n_components?: number;
}
/** Native `models.pls.pls_fit_simple` (transformer, regressor). */
export declare class SimplePLS extends NativeEstimator implements Regressor, Transformer {
    readonly methodId = "models.pls.pls_fit_simple";
    readonly paramTypes: {
        readonly n_components: "int";
    };
    constructor(params?: SimplePLSParams);
    predict(X: Matrix): Matrix;
    transform(X: Matrix): Matrix;
}
/** Parameters of PLSRegression; unset values take the native defaults. */
export interface PLSRegressionParams {
    /** Default 2. */
    n_components?: number;
    /** Default "nipals". */
    solver?: "nipals" | "simpls" | "orthogonal_scores" | "kernel_algorithm" | "wide_kernel" | "svd" | "power" | "randomized_svd";
    /** Default true. */
    center_x?: boolean;
    /** Default true. */
    scale_x?: boolean;
    /** Default true. */
    center_y?: boolean;
    /** Default true. */
    scale_y?: boolean;
    /** Default "standard". */
    kernel_variant?: "standard" | "ikpls1" | "ikpls2";
    /** Default 500. */
    max_iter?: number;
    /** Default 1e-06. */
    tol?: number;
    /** Default 0. */
    sparse_alpha?: number;
}
/** Native `models.pls.pls_regression` (transformer, regressor). */
export declare class PLSRegression extends NativeEstimator implements Regressor, Transformer {
    readonly methodId = "models.pls.pls_regression";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly solver: "enum";
        readonly center_x: "bool";
        readonly scale_x: "bool";
        readonly center_y: "bool";
        readonly scale_y: "bool";
        readonly kernel_variant: "enum";
        readonly max_iter: "int";
        readonly tol: "double";
        readonly sparse_alpha: "double";
    };
    constructor(params?: PLSRegressionParams);
    predict(X: Matrix): Matrix;
    transform(X: Matrix): Matrix;
}
/** Parameters of PLSSVD; unset values take the native defaults. */
export interface PLSSVDParams {
    /** Default 2. */
    n_components?: number;
    /** Default true. */
    center_x?: boolean;
    /** Default true. */
    scale_x?: boolean;
    /** Default true. */
    center_y?: boolean;
    /** Default true. */
    scale_y?: boolean;
}
/** Native `models.pls.pls_svd` (transformer). */
export declare class PLSSVD extends NativeEstimator implements Transformer {
    readonly methodId = "models.pls.pls_svd";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly center_x: "bool";
        readonly scale_x: "bool";
        readonly center_y: "bool";
        readonly scale_y: "bool";
    };
    constructor(params?: PLSSVDParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of ContinuumRegression; unset values take the native defaults. */
export interface ContinuumRegressionParams {
    /** Default 2. */
    n_components?: number;
    /** Default 0.5. */
    alpha?: number;
    /** Default "roundoff". */
    root_stop?: "roundoff" | "tolerance";
    /** Default "none". */
    preset?: "none" | "jico_0_1";
}
/** Native `models.regularized.continuum_regression` (regressor). */
export declare class ContinuumRegression extends NativeEstimator implements Regressor {
    readonly methodId = "models.regularized.continuum_regression";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly alpha: "double";
        readonly root_stop: "enum";
        readonly preset: "enum";
    };
    constructor(params?: ContinuumRegressionParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of Ridge; unset values take the native defaults. */
export interface RidgeParams {
    /** Default 1. */
    alpha?: number;
    /** Default true. */
    center_x?: boolean;
    /** Default true. */
    scale_x?: boolean;
    /** Default true. */
    center_y?: boolean;
}
/** Native `models.regularized.ridge` (regressor). */
export declare class Ridge extends NativeEstimator implements Regressor {
    readonly methodId = "models.regularized.ridge";
    readonly paramTypes: {
        readonly alpha: "double";
        readonly center_x: "bool";
        readonly scale_x: "bool";
        readonly center_y: "bool";
    };
    constructor(params?: RidgeParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of RidgePLS; unset values take the native defaults. */
export interface RidgePLSParams {
    /** Default 2. */
    n_components?: number;
    /** Default 0.1. */
    ridge_lambda?: number;
    /** Default true. */
    center_x?: boolean;
    /** Default true. */
    scale_x?: boolean;
    /** Default true. */
    center_y?: boolean;
    /** Default true. */
    scale_y?: boolean;
}
/** Native `models.regularized.ridge_pls` (regressor). */
export declare class RidgePLS extends NativeEstimator implements Regressor {
    readonly methodId = "models.regularized.ridge_pls";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly ridge_lambda: "double";
        readonly center_x: "bool";
        readonly scale_x: "bool";
        readonly center_y: "bool";
        readonly scale_y: "bool";
    };
    constructor(params?: RidgePLSParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of RobustPLS; unset values take the native defaults. */
export interface RobustPLSParams {
    /** Default 2. */
    n_components?: number;
    /** Default 0. */
    huber_k?: number;
    /** Default 30. */
    max_irls_iter?: number;
    /** Default true. */
    center_x?: boolean;
    /** Default false. */
    scale_x?: boolean;
    /** Default true. */
    center_y?: boolean;
    /** Default false. */
    scale_y?: boolean;
    /** Default "prm". */
    weighting?: "prm" | "huber" | "tukey";
    /** Default 0. */
    tol?: number;
    /** Default "l1_median". */
    centring?: "l1_median" | "column_median";
    /** Default "none". */
    preset?: "none" | "chemometrics_1_4_4" | "chemometrics_1_4_4_l1m";
}
/** Native `models.regularized.robust_pls` (regressor). */
export declare class RobustPLS extends NativeEstimator implements Regressor {
    readonly methodId = "models.regularized.robust_pls";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly huber_k: "double";
        readonly max_irls_iter: "int";
        readonly center_x: "bool";
        readonly scale_x: "bool";
        readonly center_y: "bool";
        readonly scale_y: "bool";
        readonly weighting: "enum";
        readonly tol: "double";
        readonly centring: "enum";
        readonly preset: "enum";
    };
    constructor(params?: RobustPLSParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of WeightedPLS; unset values take the native defaults. */
export interface WeightedPLSParams {
    /** Default 2. */
    n_components?: number;
    /** Default true. */
    center_x?: boolean;
    /** Default true. */
    scale_x?: boolean;
    /** Default true. */
    center_y?: boolean;
    /** Default true. */
    scale_y?: boolean;
    /** Default 1. */
    ddof?: number;
    /** Default "origin". */
    uncentered_scale?: "origin" | "weighted_mean";
    /** Default "none". */
    preset?: "none" | "ikpls";
}
/** Native `models.regularized.weighted_pls` (regressor). */
export declare class WeightedPLS extends NativeEstimator implements Regressor {
    readonly methodId = "models.regularized.weighted_pls";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly center_x: "bool";
        readonly scale_x: "bool";
        readonly center_y: "bool";
        readonly scale_y: "bool";
        readonly ddof: "int";
        readonly uncentered_scale: "enum";
        readonly preset: "enum";
    };
    constructor(params?: WeightedPLSParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of FusedSparsePLS; unset values take the native defaults. */
export interface FusedSparsePLSParams {
    /** Default 2. */
    n_components?: number;
    /** Default 0.05. */
    l1_lambda?: number;
    /** Default 0.05. */
    fusion_lambda?: number;
}
/** Native `models.sparse.fused_sparse_pls` (regressor). */
export declare class FusedSparsePLS extends NativeEstimator implements Regressor {
    readonly methodId = "models.sparse.fused_sparse_pls";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly l1_lambda: "double";
        readonly fusion_lambda: "double";
    };
    constructor(params?: FusedSparsePLSParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of GroupSparsePLS; unset values take the native defaults. */
export interface GroupSparsePLSParams {
    /** Default 2. */
    n_components?: number;
    /** Default [0]. */
    keep_groups?: number[];
    /** Default "regression". */
    mode?: "regression" | "canonical";
    /** Default true. */
    scale?: boolean;
    /** Default 500. */
    max_iter?: number;
    /** Default 1e-06. */
    tol?: number;
}
/** Native `models.sparse.group_sparse_pls` (regressor). Required fit inputs: feature_groups. */
export declare class GroupSparsePLS extends NativeEstimator implements Regressor {
    readonly methodId = "models.sparse.group_sparse_pls";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly keep_groups: "int_array";
        readonly mode: "enum";
        readonly scale: "bool";
        readonly max_iter: "int";
        readonly tol: "double";
    };
    constructor(params?: GroupSparsePLSParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of SparsePLSDA; unset values take the native defaults. */
export interface SparsePLSDAParams {
    /** Default 2. */
    n_components?: number;
    /** Default 0.05. */
    sparsity_lambda?: number;
    /** Default "simpls". */
    select?: "simpls" | "pls2";
    /** Default "lda". */
    classifier?: "indicator" | "lda";
}
/** Native `models.sparse.sparse_pls_da` (classifier). Required fit inputs: labels. */
export declare class SparsePLSDA extends NativeEstimator implements Classifier {
    readonly methodId = "models.sparse.sparse_pls_da";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly sparsity_lambda: "double";
        readonly select: "enum";
        readonly classifier: "enum";
    };
    protected readonly labelTarget = true;
    constructor(params?: SparsePLSDAParams);
    decisionFunction(X: Matrix): Matrix;
    predictLabels(X: Matrix): number[];
    classes(): number[];
}
/** Parameters of SparseSIMPLS; unset values take the native defaults. */
export interface SparseSIMPLSParams {
    /** Default 2. */
    n_components?: number;
    /** Default 0.05. */
    sparsity_lambda?: number;
}
/** Native `models.sparse.sparse_simpls` (regressor). */
export declare class SparseSIMPLS extends NativeEstimator implements Regressor {
    readonly methodId = "models.sparse.sparse_simpls";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly sparsity_lambda: "double";
    };
    constructor(params?: SparseSIMPLSParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of ECR; unset values take the native defaults. */
export interface ECRParams {
    /** Default 2. */
    n_components?: number;
    /** Default 0.5. */
    alpha?: number;
    /** Default "none". */
    preset?: "none" | "libpls_1_95";
}
/** Native `models.specialized.ecr` (regressor). */
export declare class ECR extends NativeEstimator implements Regressor {
    readonly methodId = "models.specialized.ecr";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly alpha: "double";
        readonly preset: "enum";
    };
    constructor(params?: ECRParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of ExponentialPLS; unset values take the native defaults. */
export interface ExponentialPLSParams {
    /** Default 2. */
    n_components?: number;
    /** Default 1. */
    forgetting_factor?: number;
    /** Default true. */
    scale_x?: boolean;
    /** Default true. */
    scale_y?: boolean;
}
/** Native `models.specialized.exponential_pls` (transformer, regressor). */
export declare class ExponentialPLS extends NativeEstimator implements Regressor, Transformer {
    readonly methodId = "models.specialized.exponential_pls";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly forgetting_factor: "double";
        readonly scale_x: "bool";
        readonly scale_y: "bool";
    };
    constructor(params?: ExponentialPLSParams);
    predict(X: Matrix): Matrix;
    transform(X: Matrix): Matrix;
}
/** Parameters of GPRPLS; unset values take the native defaults. */
export interface GPRPLSParams {
    /** Default 2. */
    n_components?: number;
    /** Default 1. */
    length_scale?: number;
    /** Default 0.001. */
    noise_level?: number;
}
/** Native `models.specialized.gpr_pls` (regressor). */
export declare class GPRPLS extends NativeEstimator implements Regressor {
    readonly methodId = "models.specialized.gpr_pls";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly length_scale: "double";
        readonly noise_level: "double";
    };
    constructor(params?: GPRPLSParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of KoopmanPLS; unset values take the native defaults. */
export interface KoopmanPLSParams {
    /** Default 2. */
    n_components?: number;
    /** Default true. */
    standardize?: boolean;
    /** Default "identity". */
    feature_map?: "identity" | "polynomial" | "rbf";
    /** Default 2. */
    degree?: number;
    /** Default true. */
    include_original?: boolean;
    /** Default 100. */
    n_random_features?: number;
    /** Default 0. */
    gamma?: number;
    /** Optional: unset by default. */
    seed?: number;
    /** Default 0. */
    horizon?: number;
}
/** Native `models.specialized.koopman_pls` (transformer, regressor). */
export declare class KoopmanPLS extends NativeEstimator implements Regressor, Transformer {
    readonly methodId = "models.specialized.koopman_pls";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly standardize: "bool";
        readonly feature_map: "enum";
        readonly degree: "int";
        readonly include_original: "bool";
        readonly n_random_features: "int";
        readonly gamma: "double";
        readonly seed: "int";
        readonly horizon: "int";
    };
    constructor(params?: KoopmanPLSParams);
    predict(X: Matrix): Matrix;
    transform(X: Matrix): Matrix;
}
/** Parameters of MissingAwareNIPALS; unset values take the native defaults. */
export interface MissingAwareNIPALSParams {
    /** Default 2. */
    n_components?: number;
    /** Default 1e-26. */
    tol?: number;
    /** Default 10000. */
    max_iter?: number;
    /** Default "error". */
    on_exhaustion?: "error" | "keep_last";
    /** Default "drop_rows". */
    missing_response?: "drop_rows" | "observed_entries";
    /** Default "none". */
    preset?: "none" | "mixomics";
}
/** Native `models.specialized.missing_aware_nipals` (regressor). */
export declare class MissingAwareNIPALS extends NativeEstimator implements Regressor {
    readonly methodId = "models.specialized.missing_aware_nipals";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly tol: "double";
        readonly max_iter: "int";
        readonly on_exhaustion: "enum";
        readonly missing_response: "enum";
        readonly preset: "enum";
    };
    constructor(params?: MissingAwareNIPALSParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of RecursivePLS; unset values take the native defaults. */
export interface RecursivePLSParams {
    /** Default 2. */
    n_components?: number;
    /** Required. */
    window_size?: number;
    /** Default true. */
    scale_x?: boolean;
    /** Default true. */
    scale_y?: boolean;
}
/** Native `models.specialized.recursive` (transformer, regressor). */
export declare class RecursivePLS extends NativeEstimator implements Regressor, Transformer {
    readonly methodId = "models.specialized.recursive";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly window_size: "int";
        readonly scale_x: "bool";
        readonly scale_y: "bool";
    };
    constructor(params?: RecursivePLSParams);
    predict(X: Matrix): Matrix;
    transform(X: Matrix): Matrix;
}
/** Parameters of NPLS; unset values take the native defaults. */
export interface NPLSParams {
    /** Default 2. */
    n_components?: number;
    /** Required. */
    mode_j?: number;
    /** Required. */
    mode_k?: number;
}
/** Native `models.specialized.tensor_pls` (regressor). */
export declare class NPLS extends NativeEstimator implements Regressor {
    readonly methodId = "models.specialized.tensor_pls";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly mode_j: "int";
        readonly mode_k: "int";
    };
    constructor(params?: NPLSParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of DIPLS; unset values take the native defaults. */
export interface DIPLSParams {
    /** Default 2. */
    n_components?: number;
    /** Default 1. */
    di_lambda?: number;
    /** Default "none". */
    preset?: "none" | "diplslib_2_5";
}
/** Native `models.transfer.di_pls` (regressor). Required fit inputs: target_domain. */
export declare class DIPLS extends NativeEstimator implements Regressor {
    readonly methodId = "models.transfer.di_pls";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly di_lambda: "double";
        readonly preset: "enum";
    };
    constructor(params?: DIPLSParams);
    predict(X: Matrix): Matrix;
}
/** Parameters of DS; unset values take the native defaults. */
export interface DSParams {
    /** Default false. */
    fit_intercept?: boolean;
    /** Default 0. */
    n_components?: number;
    /** Default 0. */
    tol?: number;
    /** Default "none". */
    preset?: "none" | "specproc";
}
/** Native `models.transfer.ds` (transformer). Required fit inputs: target_domain. */
export declare class DS extends NativeEstimator implements Transformer {
    readonly methodId = "models.transfer.ds";
    readonly paramTypes: {
        readonly fit_intercept: "bool";
        readonly n_components: "int";
        readonly tol: "double";
        readonly preset: "enum";
    };
    constructor(params?: DSParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of PDS; unset values take the native defaults. */
export interface PDSParams {
    /** Default 2. */
    window_half_width?: number;
    /** Default "least_squares". */
    local_model?: "least_squares" | "pls";
    /** Default 2. */
    n_components?: number;
    /** Default true. */
    scale?: boolean;
    /** Default 0. */
    blend?: number;
    /** Default "none". */
    preset?: "none" | "chemotools" | "specproc";
}
/** Native `models.transfer.pds` (transformer). Required fit inputs: target_domain. */
export declare class PDS extends NativeEstimator implements Transformer {
    readonly methodId = "models.transfer.pds";
    readonly paramTypes: {
        readonly window_half_width: "int";
        readonly local_model: "enum";
        readonly n_components: "int";
        readonly scale: "bool";
        readonly blend: "double";
        readonly preset: "enum";
    };
    constructor(params?: PDSParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of CorrelationOptimizedWarping; unset values take the native defaults. */
export interface CorrelationOptimizedWarpingParams {
    /** Default []. */
    reference?: number[];
    /** Default 32. */
    interval_size?: number;
    /** Default 5. */
    max_shift?: number;
}
/** Native `preprocessing.alignment.cow_align` (transformer). */
export declare class CorrelationOptimizedWarping extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.alignment.cow_align";
    readonly paramTypes: {
        readonly reference: "double_array";
        readonly interval_size: "int";
        readonly max_shift: "int";
    };
    constructor(params?: CorrelationOptimizedWarpingParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of DynamicTimeWarpingAlignment; unset values take the native defaults. */
export interface DynamicTimeWarpingAlignmentParams {
    /** Default []. */
    reference?: number[];
}
/** Native `preprocessing.alignment.dtw_align` (transformer). */
export declare class DynamicTimeWarpingAlignment extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.alignment.dtw_align";
    readonly paramTypes: {
        readonly reference: "double_array";
    };
    constructor(params?: DynamicTimeWarpingAlignmentParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of IcoshiftAlignment; unset values take the native defaults. */
export interface IcoshiftAlignmentParams {
    /** Default []. */
    reference?: number[];
    /** Default 32. */
    interval_size?: number;
    /** Default 5. */
    max_shift?: number;
    /** Default "align". */
    tail_mode?: "align" | "keep_last";
    /** Default "manual". */
    lag_bounds?: "manual" | "half_interval";
    /** Default "none". */
    preset?: "none" | "icoshift_octave";
}
/** Native `preprocessing.alignment.icoshift_align` (transformer). */
export declare class IcoshiftAlignment extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.alignment.icoshift_align";
    readonly paramTypes: {
        readonly reference: "double_array";
        readonly interval_size: "int";
        readonly max_shift: "int";
        readonly tail_mode: "enum";
        readonly lag_bounds: "enum";
        readonly preset: "enum";
    };
    constructor(params?: IcoshiftAlignmentParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of CrossCorrelationAlignment; unset values take the native defaults. */
export interface CrossCorrelationAlignmentParams {
    /** Default []. */
    reference?: number[];
    /** Default 5. */
    max_shift?: number;
}
/** Native `preprocessing.alignment.xcorr_align` (transformer). */
export declare class CrossCorrelationAlignment extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.alignment.xcorr_align";
    readonly paramTypes: {
        readonly reference: "double_array";
        readonly max_shift: "int";
    };
    constructor(params?: CrossCorrelationAlignmentParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of AirPLS; unset values take the native defaults. */
export interface AirPLSParams {
    /** Default 1000000. */
    lam?: number;
    /** Default 50. */
    max_iter?: number;
    /** Default 0.001. */
    tol?: number;
    /** Default 0.1. */
    edge_fraction?: number;
    /** Default 0.05. */
    edge_weight?: number;
    /** Default "edge_window". */
    endpoint_mode?: "edge_window" | "adaptive_endpoints";
    /** Default 2. */
    difference_order?: number;
    /** Default "none". */
    preset?: "none" | "authors_m" | "authors_r";
}
/** Native `preprocessing.baselines.airpls` (transformer). */
export declare class AirPLS extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.baselines.airpls";
    readonly paramTypes: {
        readonly lam: "double";
        readonly max_iter: "int";
        readonly tol: "double";
        readonly edge_fraction: "double";
        readonly edge_weight: "double";
        readonly endpoint_mode: "enum";
        readonly difference_order: "int";
        readonly preset: "enum";
    };
    constructor(params?: AirPLSParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of ArPLS; unset values take the native defaults. */
export interface ArPLSParams {
    /** Default 100000. */
    lam?: number;
    /** Default 50. */
    max_iter?: number;
    /** Default 0.001. */
    tol?: number;
}
/** Native `preprocessing.baselines.arpls` (transformer). */
export declare class ArPLS extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.baselines.arpls";
    readonly paramTypes: {
        readonly lam: "double";
        readonly max_iter: "int";
        readonly tol: "double";
    };
    constructor(params?: ArPLSParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of AsLS; unset values take the native defaults. */
export interface AsLSParams {
    /** Default 1000000. */
    lam?: number;
    /** Default 0.01. */
    p?: number;
    /** Default 50. */
    max_iter?: number;
    /** Default 0.001. */
    tol?: number;
}
/** Native `preprocessing.baselines.asls` (transformer). */
export declare class AsLS extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.baselines.asls";
    readonly paramTypes: {
        readonly lam: "double";
        readonly p: "double";
        readonly max_iter: "int";
        readonly tol: "double";
    };
    constructor(params?: AsLSParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of BEADS; unset values take the native defaults. */
export interface BEADSParams {
    /** Default 100. */
    lam_0?: number;
    /** Default 0.5. */
    lam_1?: number;
    /** Default 0.5. */
    lam_2?: number;
    /** Default 50. */
    max_iter?: number;
    /** Default 0.001. */
    tol?: number;
}
/** Native `preprocessing.baselines.beads` (transformer). */
export declare class BEADS extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.baselines.beads";
    readonly paramTypes: {
        readonly lam_0: "double";
        readonly lam_1: "double";
        readonly lam_2: "double";
        readonly max_iter: "int";
        readonly tol: "double";
    };
    constructor(params?: BEADSParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of Detrend; unset values take the native defaults. */
export interface DetrendParams {
    /** Default 1. */
    polyorder?: number;
    /** Default []. */
    bp?: number[];
}
/** Native `preprocessing.baselines.detrend` (transformer). */
export declare class Detrend extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.baselines.detrend";
    readonly paramTypes: {
        readonly polyorder: "int";
        readonly bp: "int_array";
    };
    constructor(params?: DetrendParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of IAsLS; unset values take the native defaults. */
export interface IAsLSParams {
    /** Default 1000000. */
    lam?: number;
    /** Default 0.01. */
    p?: number;
    /** Default 0.0001. */
    lam_1?: number;
    /** Default 2. */
    polyorder?: number;
    /** Default 2. */
    diff_order?: number;
    /** Default 50. */
    max_iter?: number;
    /** Default 0.001. */
    tol?: number;
}
/** Native `preprocessing.baselines.iasls` (transformer). */
export declare class IAsLS extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.baselines.iasls";
    readonly paramTypes: {
        readonly lam: "double";
        readonly p: "double";
        readonly lam_1: "double";
        readonly polyorder: "int";
        readonly diff_order: "int";
        readonly max_iter: "int";
        readonly tol: "double";
    };
    constructor(params?: IAsLSParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of IModPoly; unset values take the native defaults. */
export interface IModPolyParams {
    /** Default 2. */
    polyorder?: number;
    /** Default 250. */
    max_iter?: number;
    /** Default 0.05. */
    tol?: number;
    /** Default true. */
    mask_initial_peaks?: boolean;
    /** Default "retained". */
    deviation_points?: "retained" | "all";
}
/** Native `preprocessing.baselines.imodpoly` (transformer). */
export declare class IModPoly extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.baselines.imodpoly";
    readonly paramTypes: {
        readonly polyorder: "int";
        readonly max_iter: "int";
        readonly tol: "double";
        readonly mask_initial_peaks: "bool";
        readonly deviation_points: "enum";
    };
    constructor(params?: IModPolyParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of ModPoly; unset values take the native defaults. */
export interface ModPolyParams {
    /** Default 2. */
    polyorder?: number;
    /** Default 250. */
    max_iter?: number;
    /** Default 0.001. */
    tol?: number;
    /** Default "original". */
    reference_spectrum?: "original" | "previous";
    /** Default "paper". */
    stop_rule?: "paper" | "spectrum_change" | "baseline_change";
}
/** Native `preprocessing.baselines.modpoly` (transformer). */
export declare class ModPoly extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.baselines.modpoly";
    readonly paramTypes: {
        readonly polyorder: "int";
        readonly max_iter: "int";
        readonly tol: "double";
        readonly reference_spectrum: "enum";
        readonly stop_rule: "enum";
    };
    constructor(params?: ModPolyParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of RollingBall; unset values take the native defaults. */
export interface RollingBallParams {
    /** Default 20. */
    half_window?: number;
    /** Default 0. */
    smooth_half_window?: number;
    /** Default "truncate". */
    edge_mode?: "truncate" | "linear_extrapolate" | "staggered_recurrence";
    /** Default "fixed". */
    radius_rule?: "fixed" | "per_channel";
    /** Default []. */
    channel_half_widths?: number[];
    /** Default false. */
    round_background?: boolean;
    /** Default "none". */
    preset?: "none" | "kneen_1996" | "liland_2010";
}
/** Native `preprocessing.baselines.rolling_ball` (transformer). */
export declare class RollingBall extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.baselines.rolling_ball";
    readonly paramTypes: {
        readonly half_window: "int";
        readonly smooth_half_window: "int";
        readonly edge_mode: "enum";
        readonly radius_rule: "enum";
        readonly channel_half_widths: "int_array";
        readonly round_background: "bool";
        readonly preset: "enum";
    };
    constructor(params?: RollingBallParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of ScoreAugmentedProjectionStandardization; unset values take the native defaults. */
export interface ScoreAugmentedProjectionStandardizationParams {
    /** Default 5. */
    n_components?: number;
    /** Default 1. */
    score_weight?: number;
    /** Default true. */
    fit_intercept?: boolean;
    /** Default 0. */
    ridge?: number;
}
/** Native `preprocessing.baselines.saps` (transformer). Required fit inputs: target_domain. */
export declare class ScoreAugmentedProjectionStandardization extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.baselines.saps";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly score_weight: "double";
        readonly fit_intercept: "bool";
        readonly ridge: "double";
    };
    constructor(params?: ScoreAugmentedProjectionStandardizationParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of SNIP; unset values take the native defaults. */
export interface SNIPParams {
    /** Default 20. */
    max_half_window?: number;
    /** Default false. */
    decreasing?: boolean;
    /** Default 0. */
    smooth_half_window?: number;
}
/** Native `preprocessing.baselines.snip` (transformer). */
export declare class SNIP extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.baselines.snip";
    readonly paramTypes: {
        readonly max_half_window: "int";
        readonly decreasing: "bool";
        readonly smooth_half_window: "int";
    };
    constructor(params?: SNIPParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of Derivate; unset values take the native defaults. */
export interface DerivateParams {
    /** Default 1. */
    order?: number;
    /** Default 1. */
    delta?: number;
}
/** Native `preprocessing.derivatives.derivate` (transformer). */
export declare class Derivate extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.derivatives.derivate";
    readonly paramTypes: {
        readonly order: "int";
        readonly delta: "double";
    };
    constructor(params?: DerivateParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of FirstDerivative; unset values take the native defaults. */
export interface FirstDerivativeParams {
    /** Default 1. */
    delta?: number;
    /** Default 2. */
    edge_order?: number;
}
/** Native `preprocessing.derivatives.first_derivative` (transformer). */
export declare class FirstDerivative extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.derivatives.first_derivative";
    readonly paramTypes: {
        readonly delta: "double";
        readonly edge_order: "int";
    };
    constructor(params?: FirstDerivativeParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of NorrisWilliams; unset values take the native defaults. */
export interface NorrisWilliamsParams {
    /** Default 5. */
    segment?: number;
    /** Default 5. */
    gap?: number;
    /** Default 1. */
    derivative_order?: number;
    /** Default 1. */
    delta?: number;
    /** Default "centered_gap". */
    formulation?: "smooth_then_difference" | "fused_gap_stencil" | "separated_segments" | "centered_gap";
    /** Default "none". */
    preset?: "none" | "chemotools" | "prospectr";
}
/** Native `preprocessing.derivatives.norris_williams` (transformer). */
export declare class NorrisWilliams extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.derivatives.norris_williams";
    readonly paramTypes: {
        readonly segment: "int";
        readonly gap: "int";
        readonly derivative_order: "int";
        readonly delta: "double";
        readonly formulation: "enum";
        readonly preset: "enum";
    };
    constructor(params?: NorrisWilliamsParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of SavitzkyGolay; unset values take the native defaults. */
export interface SavitzkyGolayParams {
    /** Default 5. */
    window_length?: number;
    /** Default 2. */
    polyorder?: number;
    /** Default 0. */
    deriv?: number;
    /** Default 1. */
    delta?: number;
    /** Default "mirror". */
    mode?: "mirror" | "constant" | "nearest" | "wrap" | "interp";
    /** Default 0. */
    cval?: number;
}
/** Native `preprocessing.derivatives.savitzky_golay` (transformer). */
export declare class SavitzkyGolay extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.derivatives.savitzky_golay";
    readonly paramTypes: {
        readonly window_length: "int";
        readonly polyorder: "int";
        readonly deriv: "int";
        readonly delta: "double";
        readonly mode: "enum";
        readonly cval: "double";
    };
    constructor(params?: SavitzkyGolayParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of SecondDerivative; unset values take the native defaults. */
export interface SecondDerivativeParams {
    /** Default 1. */
    delta?: number;
    /** Default 2. */
    edge_order?: number;
}
/** Native `preprocessing.derivatives.second_derivative` (transformer). */
export declare class SecondDerivative extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.derivatives.second_derivative";
    readonly paramTypes: {
        readonly delta: "double";
        readonly edge_order: "int";
    };
    constructor(params?: SecondDerivativeParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of FlexiblePCA; unset values take the native defaults. */
export interface FlexiblePCAParams {
    /** Default 5. */
    n_components?: number;
    /** Default false. */
    whiten?: boolean;
    /** Default "auto". */
    svd_solver?: "auto" | "full";
}
/** Native `preprocessing.feature_selection.flexible_pca` (transformer). */
export declare class FlexiblePCA extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.feature_selection.flexible_pca";
    readonly paramTypes: {
        readonly n_components: "double";
        readonly whiten: "bool";
        readonly svd_solver: "enum";
    };
    constructor(params?: FlexiblePCAParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of FlexibleSVD; unset values take the native defaults. */
export interface FlexibleSVDParams {
    /** Default 5. */
    n_components?: number;
    /** Default "left". */
    sign_orientation?: "left" | "right";
    /** Default "auto". */
    algorithm?: "auto" | "full" | "randomized";
    /** Default 2. */
    n_iter?: number;
    /** Default 0. */
    random_state?: number;
}
/** Native `preprocessing.feature_selection.flexible_svd` (transformer). */
export declare class FlexibleSVD extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.feature_selection.flexible_svd";
    readonly paramTypes: {
        readonly n_components: "double";
        readonly sign_orientation: "enum";
        readonly algorithm: "enum";
        readonly n_iter: "int";
        readonly random_state: "int";
    };
    constructor(params?: FlexibleSVDParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of SpectralEncoding; unset values take the native defaults. */
export interface SpectralEncodingParams {
    /** Default "lvse". */
    kind?: "lvse" | "gcu";
    /** Default 64. */
    width?: number;
    /** Default 4. */
    rank?: number;
    /** Default 0. */
    overlap?: number;
    /** Default true. */
    standardize?: boolean;
    /** Default false. */
    snv?: boolean;
    /** Default 60. */
    max_iter?: number;
    /** Default 0.001. */
    tol?: number;
}
/** Native `preprocessing.feature_selection.spectral_encoding` (transformer). */
export declare class SpectralEncoding extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.feature_selection.spectral_encoding";
    readonly paramTypes: {
        readonly kind: "enum";
        readonly width: "int";
        readonly rank: "int";
        readonly overlap: "double";
        readonly standardize: "bool";
        readonly snv: "bool";
        readonly max_iter: "int";
        readonly tol: "double";
    };
    constructor(params?: SpectralEncodingParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of EPO; unset values take the native defaults. */
export interface EPOParams {
    /** Default true. */
    scale?: boolean;
    /** Default 1. */
    n_components?: number;
    /** Default "regression". */
    differences?: "regression" | "groups" | "design";
}
/** Native `preprocessing.orthogonalization.epo` (transformer). */
export declare class EPO extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.orthogonalization.epo";
    readonly paramTypes: {
        readonly scale: "bool";
        readonly n_components: "int";
        readonly differences: "enum";
    };
    constructor(params?: EPOParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of OSC; unset values take the native defaults. */
export interface OSCParams {
    /** Default 1. */
    n_components?: number;
    /** Default true. */
    scale?: boolean;
}
/** Native `preprocessing.orthogonalization.osc` (transformer). */
export declare class OSC extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.orthogonalization.osc";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly scale: "bool";
    };
    constructor(params?: OSCParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of AxisUnitConversion; unset values take the native defaults. */
export interface AxisUnitConversionParams {
    /** Default "nm". */
    source_unit?: "nm" | "um" | "cm-1";
    /** Default "cm-1". */
    target_unit?: "nm" | "um" | "cm-1";
    /** Default false. */
    spectral_density?: boolean;
}
/** Native `preprocessing.resampling.axis_unit_conversion` (transformer). Required fit inputs: axis. */
export declare class AxisUnitConversion extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.resampling.axis_unit_conversion";
    readonly paramTypes: {
        readonly source_unit: "enum";
        readonly target_unit: "enum";
        readonly spectral_density: "bool";
    };
    constructor(params?: AxisUnitConversionParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of CropTransformer; unset values take the native defaults. */
export interface CropTransformerParams {
    /** Required. */
    start?: number;
    /** Required. */
    end?: number;
}
/** Native `preprocessing.resampling.crop` (transformer). */
export declare class CropTransformer extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.resampling.crop";
    readonly paramTypes: {
        readonly start: "int";
        readonly end: "int";
    };
    constructor(params?: CropTransformerParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of IntegerKBinsDiscretizer; unset values take the native defaults. */
export interface IntegerKBinsDiscretizerParams {
    /** Default 5. */
    n_bins?: number;
    /** Default "uniform". */
    strategy?: "uniform" | "quantile" | "kmeans";
    /** Default "ordinal". */
    encode?: "ordinal" | "onehot";
    /** Default false. */
    return_centers?: boolean;
}
/** Native `preprocessing.resampling.kbins_discretizer` (transformer). */
export declare class IntegerKBinsDiscretizer extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.resampling.kbins_discretizer";
    readonly paramTypes: {
        readonly n_bins: "int";
        readonly strategy: "enum";
        readonly encode: "enum";
        readonly return_centers: "bool";
    };
    constructor(params?: IntegerKBinsDiscretizerParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of RangeDiscretizer; unset values take the native defaults. */
export interface RangeDiscretizerParams {
    /** Required. */
    edges?: number[];
}
/** Native `preprocessing.resampling.range_discretizer` (transformer). */
export declare class RangeDiscretizer extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.resampling.range_discretizer";
    readonly paramTypes: {
        readonly edges: "double_array";
    };
    constructor(params?: RangeDiscretizerParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of ResampleTransformer; unset values take the native defaults. */
export interface ResampleTransformerParams {
    /** Required. */
    num_samples?: number;
}
/** Native `preprocessing.resampling.resample_transformer` (transformer). */
export declare class ResampleTransformer extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.resampling.resample_transformer";
    readonly paramTypes: {
        readonly num_samples: "int";
    };
    constructor(params?: ResampleTransformerParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of Resampler; unset values take the native defaults. */
export interface ResamplerParams {
    /** Default []. */
    target_wavelengths?: number[];
    /** Default "linear". */
    method?: "linear" | "nearest" | "cubic" | "quadratic" | "zero";
    /** Default 0. */
    crop_min?: number;
    /** Default 0. */
    crop_max?: number;
    /** Default false. */
    use_crop?: boolean;
    /** Default 0. */
    fill_value?: number;
    /** Default false. */
    bounds_error?: boolean;
    /** Default false. */
    extrapolate?: boolean;
    /** Default 0. */
    tgt_min?: number;
    /** Default 1. */
    tgt_step?: number;
    /** Default 0. */
    tgt_n?: number;
    /** Optional: unset by default. */
    axis_unit?: "unspecified" | "nm" | "um" | "cm-1";
}
/** Native `preprocessing.resampling.resampler` (transformer). Required fit inputs: axis. */
export declare class Resampler extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.resampling.resampler";
    readonly paramTypes: {
        readonly target_wavelengths: "double_array";
        readonly method: "enum";
        readonly crop_min: "double";
        readonly crop_max: "double";
        readonly use_crop: "bool";
        readonly fill_value: "double";
        readonly bounds_error: "bool";
        readonly extrapolate: "bool";
        readonly tgt_min: "double";
        readonly tgt_step: "double";
        readonly tgt_n: "int";
        readonly axis_unit: "enum";
    };
    constructor(params?: ResamplerParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of BaselineCenter; unset values take the native defaults. */
export interface BaselineCenterParams {
}
/** Native `preprocessing.scaling.baseline` (transformer). */
export declare class BaselineCenter extends NativeEstimator implements InvertibleTransformer {
    readonly methodId = "preprocessing.scaling.baseline";
    readonly paramTypes: {};
    constructor(params?: BaselineCenterParams);
    transform(X: Matrix): Matrix;
    inverseTransform(X: Matrix): Matrix;
}
/** Parameters of BlockRms; unset values take the native defaults. */
export interface BlockRmsParams {
}
/** Native `preprocessing.scaling.block_rms` (transformer). */
export declare class BlockRms extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.scaling.block_rms";
    readonly paramTypes: {};
    constructor(params?: BlockRmsParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of LogTransform; unset values take the native defaults. */
export interface LogTransformParams {
    /** Default 0. */
    base?: number;
    /** Default 0. */
    offset?: number;
    /** Default true. */
    auto_offset?: boolean;
    /** Default 1e-08. */
    min_value?: number;
}
/** Native `preprocessing.scaling.log_transform` (transformer). */
export declare class LogTransform extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.scaling.log_transform";
    readonly paramTypes: {
        readonly base: "double";
        readonly offset: "double";
        readonly auto_offset: "bool";
        readonly min_value: "double";
    };
    constructor(params?: LogTransformParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of Normalize; unset values take the native defaults. */
export interface NormalizeParams {
    /** Default -1. */
    feature_min?: number;
    /** Default 1. */
    feature_max?: number;
}
/** Native `preprocessing.scaling.normalize` (transformer). */
export declare class Normalize extends NativeEstimator implements InvertibleTransformer {
    readonly methodId = "preprocessing.scaling.normalize";
    readonly paramTypes: {
        readonly feature_min: "double";
        readonly feature_max: "double";
    };
    constructor(params?: NormalizeParams);
    transform(X: Matrix): Matrix;
    inverseTransform(X: Matrix): Matrix;
}
/** Parameters of RowL2Normalize; unset values take the native defaults. */
export interface RowL2NormalizeParams {
}
/** Native `preprocessing.scaling.row_l2_normalize` (transformer). */
export declare class RowL2Normalize extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.scaling.row_l2_normalize";
    readonly paramTypes: {};
    constructor(params?: RowL2NormalizeParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of SimpleScale; unset values take the native defaults. */
export interface SimpleScaleParams {
}
/** Native `preprocessing.scaling.simple_scale` (transformer). */
export declare class SimpleScale extends NativeEstimator implements InvertibleTransformer {
    readonly methodId = "preprocessing.scaling.simple_scale";
    readonly paramTypes: {};
    constructor(params?: SimpleScaleParams);
    transform(X: Matrix): Matrix;
    inverseTransform(X: Matrix): Matrix;
}
/** Parameters of StandardScale; unset values take the native defaults. */
export interface StandardScaleParams {
    /** Default true. */
    with_mean?: boolean;
    /** Default true. */
    with_std?: boolean;
    /** Default 0. */
    ddof?: number;
}
/** Native `preprocessing.scaling.standard_scale` (transformer). */
export declare class StandardScale extends NativeEstimator implements InvertibleTransformer {
    readonly methodId = "preprocessing.scaling.standard_scale";
    readonly paramTypes: {
        readonly with_mean: "bool";
        readonly with_std: "bool";
        readonly ddof: "int";
    };
    constructor(params?: StandardScaleParams);
    transform(X: Matrix): Matrix;
    inverseTransform(X: Matrix): Matrix;
}
/** Parameters of AreaNormalization; unset values take the native defaults. */
export interface AreaNormalizationParams {
    /** Default "sum". */
    method?: "sum" | "abs_sum" | "trapz";
}
/** Native `preprocessing.scatter.area_normalization` (transformer). */
export declare class AreaNormalization extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.scatter.area_normalization";
    readonly paramTypes: {
        readonly method: "enum";
    };
    constructor(params?: AreaNormalizationParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of CorrelationWeightedSNV; unset values take the native defaults. */
export interface CorrelationWeightedSNVParams {
    /** Default 1e-12. */
    eps?: number;
}
/** Native `preprocessing.scatter.correlation_weighted_snv` (transformer). */
export declare class CorrelationWeightedSNV extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.scatter.correlation_weighted_snv";
    readonly paramTypes: {
        readonly eps: "double";
    };
    constructor(params?: CorrelationWeightedSNVParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of EMSC; unset values take the native defaults. */
export interface EMSCParams {
    /** Default 2. */
    degree?: number;
}
/** Native `preprocessing.scatter.emsc` (transformer). */
export declare class EMSC extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.scatter.emsc";
    readonly paramTypes: {
        readonly degree: "int";
    };
    constructor(params?: EMSCParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of LocalCentering; unset values take the native defaults. */
export interface LocalCenteringParams {
}
/** Native `preprocessing.scatter.local_centering` (transformer). Required fit inputs: target_domain. */
export declare class LocalCentering extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.scatter.local_centering";
    readonly paramTypes: {};
    constructor(params?: LocalCenteringParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of LSNV; unset values take the native defaults. */
export interface LSNVParams {
    /** Default 11. */
    window?: number;
    /** Default "reflect". */
    pad_mode?: "reflect" | "edge" | "constant";
    /** Default 0. */
    constant_value?: number;
    /** Default "pad". */
    window_edges?: "pad" | "truncate";
    /** Default 0. */
    ddof?: number;
    /** Default "none". */
    preset?: "none" | "psnv";
}
/** Native `preprocessing.scatter.local_snv` (transformer). */
export declare class LSNV extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.scatter.local_snv";
    readonly paramTypes: {
        readonly window: "int";
        readonly pad_mode: "enum";
        readonly constant_value: "double";
        readonly window_edges: "enum";
        readonly ddof: "int";
        readonly preset: "enum";
    };
    constructor(params?: LSNVParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of LocalizedMSC; unset values take the native defaults. */
export interface LocalizedMSCParams {
    /** Default 32. */
    window_size?: number;
    /** Default []. */
    reference?: number[];
    /** Default 1e-12. */
    eps?: number;
    /** Default "eps_floor". */
    slope_guard?: "eps_floor" | "none";
    /** Default "none". */
    preset?: "none" | "psnv";
}
/** Native `preprocessing.scatter.localized_msc` (transformer). */
export declare class LocalizedMSC extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.scatter.localized_msc";
    readonly paramTypes: {
        readonly window_size: "int";
        readonly reference: "double_array";
        readonly eps: "double";
        readonly slope_guard: "enum";
        readonly preset: "enum";
    };
    constructor(params?: LocalizedMSCParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of MSC; unset values take the native defaults. */
export interface MSCParams {
}
/** Native `preprocessing.scatter.msc` (transformer). */
export declare class MSC extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.scatter.msc";
    readonly paramTypes: {};
    constructor(params?: MSCParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of PiecewiseMSC; unset values take the native defaults. */
export interface PiecewiseMSCParams {
    /** Default 32. */
    window_size?: number;
    /** Default []. */
    reference?: number[];
    /** Default 1e-12. */
    eps?: number;
    /** Default 0. */
    segments?: number;
}
/** Native `preprocessing.scatter.piecewise_msc` (transformer). */
export declare class PiecewiseMSC extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.scatter.piecewise_msc";
    readonly paramTypes: {
        readonly window_size: "int";
        readonly reference: "double_array";
        readonly eps: "double";
        readonly segments: "int";
    };
    constructor(params?: PiecewiseMSCParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of PiecewiseSNV; unset values take the native defaults. */
export interface PiecewiseSNVParams {
    /** Default 32. */
    window_size?: number;
    /** Default 0. */
    ddof?: number;
    /** Default 1e-12. */
    eps?: number;
    /** Default 0. */
    segments?: number;
    /** Default "none". */
    preset?: "none" | "psnv";
}
/** Native `preprocessing.scatter.piecewise_snv` (transformer). */
export declare class PiecewiseSNV extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.scatter.piecewise_snv";
    readonly paramTypes: {
        readonly window_size: "int";
        readonly ddof: "int";
        readonly eps: "double";
        readonly segments: "int";
        readonly preset: "enum";
    };
    constructor(params?: PiecewiseSNVParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of RNV; unset values take the native defaults. */
export interface RNVParams {
    /** Default true. */
    with_center?: boolean;
    /** Default true. */
    with_scale?: boolean;
    /** Default 1.4826. */
    k?: number;
    /** Default "unscaled". */
    zero_spread?: "unscaled" | "zero";
    /** Default "propagate". */
    nan_policy?: "propagate" | "omit";
    /** Default "keep". */
    nonfinite_output?: "keep" | "zero";
    /** Default "none". */
    preset?: "none" | "mioxpektron" | "desctools";
}
/** Native `preprocessing.scatter.robust_snv` (transformer). */
export declare class RNV extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.scatter.robust_snv";
    readonly paramTypes: {
        readonly with_center: "bool";
        readonly with_scale: "bool";
        readonly k: "double";
        readonly zero_spread: "enum";
        readonly nan_policy: "enum";
        readonly nonfinite_output: "enum";
        readonly preset: "enum";
    };
    constructor(params?: RNVParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of SNV; unset values take the native defaults. */
export interface SNVParams {
    /** Default true. */
    with_mean?: boolean;
    /** Default true. */
    with_std?: boolean;
    /** Default 0. */
    ddof?: number;
    /** Default "unscaled". */
    zero_spread?: "unscaled" | "nan";
}
/** Native `preprocessing.scatter.snv` (transformer). */
export declare class SNV extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.scatter.snv";
    readonly paramTypes: {
        readonly with_mean: "bool";
        readonly with_std: "bool";
        readonly ddof: "int";
        readonly zero_spread: "enum";
    };
    constructor(params?: SNVParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of VariableSortingNormalization; unset values take the native defaults. */
export interface VariableSortingNormalizationParams {
    /** Default 2. */
    n_parameters?: number;
    /** Default 0. */
    n_pairs?: number;
    /** Default 0. */
    n_iterations?: number;
    /** Default 0. */
    tolerance?: number;
    /** Default 1. */
    weight_power?: number;
    /** Default "auto". */
    correction?: "auto" | "weighted_snv" | "weighted_emsc" | "weighted_detrend_snv";
    /** Default "strict". */
    consensus_threshold?: "strict" | "inclusive";
    /** Default "refuse". */
    empty_consensus?: "refuse" | "all_variables";
    /** Default "weighted_emsc". */
    polynomial_correction?: "weighted_emsc" | "weighted_detrend_snv";
    /** Default 0. */
    seed?: number;
    /** Default []. */
    reference?: number[];
    /** Default "none". */
    preset?: "none" | "matlab" | "matlab_prompt" | "nirapi_1_0" | "nirapi_1_0_integer";
}
/** Native `preprocessing.scatter.vsn` (transformer). */
export declare class VariableSortingNormalization extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.scatter.vsn";
    readonly paramTypes: {
        readonly n_parameters: "int";
        readonly n_pairs: "int";
        readonly n_iterations: "int";
        readonly tolerance: "double";
        readonly weight_power: "double";
        readonly correction: "enum";
        readonly consensus_threshold: "enum";
        readonly empty_consensus: "enum";
        readonly polynomial_correction: "enum";
        readonly seed: "int";
        readonly reference: "double_array";
        readonly preset: "enum";
    };
    constructor(params?: VariableSortingNormalizationParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of WeightedSNV; unset values take the native defaults. */
export interface WeightedSNVParams {
    /** Default []. */
    weights?: number[];
    /** Default 0. */
    ddof?: number;
    /** Default 1e-12. */
    eps?: number;
}
/** Native `preprocessing.scatter.weighted_snv` (transformer). */
export declare class WeightedSNV extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.scatter.weighted_snv";
    readonly paramTypes: {
        readonly weights: "double_array";
        readonly ddof: "int";
        readonly eps: "double";
    };
    constructor(params?: WeightedSNVParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of ComponentMixture; unset values take the native defaults. */
export interface ComponentMixtureParams {
    /** Required. */
    wavelengths?: number[];
    /** Required. */
    band_centers?: number[];
    /** Required. */
    band_sigmas?: number[];
    /** Required. */
    band_amplitudes?: number[];
    /** Default []. */
    band_gammas?: number[];
    /** Default []. */
    band_components?: number[];
    /** Default "peak". */
    band_scale?: "peak" | "area";
}
/** Native `preprocessing.signal_conversion.component_mixture` (transformer). */
export declare class ComponentMixture extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.signal_conversion.component_mixture";
    readonly paramTypes: {
        readonly wavelengths: "double_array";
        readonly band_centers: "double_array";
        readonly band_sigmas: "double_array";
        readonly band_amplitudes: "double_array";
        readonly band_gammas: "double_array";
        readonly band_components: "int_array";
        readonly band_scale: "enum";
    };
    constructor(params?: ComponentMixtureParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of FractionToPercent; unset values take the native defaults. */
export interface FractionToPercentParams {
}
/** Native `preprocessing.signal_conversion.fraction_to_percent` (transformer). */
export declare class FractionToPercent extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.signal_conversion.fraction_to_percent";
    readonly paramTypes: {};
    constructor(params?: FractionToPercentParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of FromAbsorbance; unset values take the native defaults. */
export interface FromAbsorbanceParams {
    /** Default false. */
    is_percent?: boolean;
}
/** Native `preprocessing.signal_conversion.from_absorbance` (transformer). */
export declare class FromAbsorbance extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.signal_conversion.from_absorbance";
    readonly paramTypes: {
        readonly is_percent: "bool";
    };
    constructor(params?: FromAbsorbanceParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of FromKubelkaMunk; unset values take the native defaults. */
export interface FromKubelkaMunkParams {
    /** Default false. */
    is_percent?: boolean;
}
/** Native `preprocessing.signal_conversion.from_kubelka_munk` (transformer). */
export declare class FromKubelkaMunk extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.signal_conversion.from_kubelka_munk";
    readonly paramTypes: {
        readonly is_percent: "bool";
    };
    constructor(params?: FromKubelkaMunkParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of KubelkaMunk; unset values take the native defaults. */
export interface KubelkaMunkParams {
    /** Default false. */
    is_percent?: boolean;
    /** Default 1e-10. */
    epsilon?: number;
}
/** Native `preprocessing.signal_conversion.kubelka_munk` (transformer). */
export declare class KubelkaMunk extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.signal_conversion.kubelka_munk";
    readonly paramTypes: {
        readonly is_percent: "bool";
        readonly epsilon: "double";
    };
    constructor(params?: KubelkaMunkParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of PercentToFraction; unset values take the native defaults. */
export interface PercentToFractionParams {
}
/** Native `preprocessing.signal_conversion.percent_to_fraction` (transformer). */
export declare class PercentToFraction extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.signal_conversion.percent_to_fraction";
    readonly paramTypes: {};
    constructor(params?: PercentToFractionParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of ReflectanceFromReferences; unset values take the native defaults. */
export interface ReflectanceFromReferencesParams {
    /** Required. */
    white_reference?: number[];
    /** Default []. */
    dark_reference?: number[];
    /** Default false. */
    as_percent?: boolean;
    /** Default "none". */
    clip?: "none" | "unit_interval";
    /** Default "none". */
    preset?: "none" | "plantcv";
}
/** Native `preprocessing.signal_conversion.reflectance_from_references` (transformer). */
export declare class ReflectanceFromReferences extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.signal_conversion.reflectance_from_references";
    readonly paramTypes: {
        readonly white_reference: "double_array";
        readonly dark_reference: "double_array";
        readonly as_percent: "bool";
        readonly clip: "enum";
        readonly preset: "enum";
    };
    constructor(params?: ReflectanceFromReferencesParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of SpliceCorrection; unset values take the native defaults. */
export interface SpliceCorrectionParams {
    /** Required. */
    splices?: number[];
    /** Default 1. */
    reference_segment?: number;
    /** Default "multiplicative". */
    method?: "multiplicative" | "additive";
    /** Default 0. */
    window?: number;
    /** Default false. */
    taper?: boolean;
    /** Optional: unset by default. */
    axis_unit?: "unspecified" | "nm" | "um" | "cm-1";
}
/** Native `preprocessing.signal_conversion.splice_correction` (transformer). Required fit inputs: axis. */
export declare class SpliceCorrection extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.signal_conversion.splice_correction";
    readonly paramTypes: {
        readonly splices: "double_array";
        readonly reference_segment: "int";
        readonly method: "enum";
        readonly window: "double";
        readonly taper: "bool";
        readonly axis_unit: "enum";
    };
    constructor(params?: SpliceCorrectionParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of ToAbsorbance; unset values take the native defaults. */
export interface ToAbsorbanceParams {
    /** Default false. */
    is_percent?: boolean;
    /** Default 1e-10. */
    epsilon?: number;
    /** Default true. */
    clip_negative?: boolean;
}
/** Native `preprocessing.signal_conversion.to_absorbance` (transformer). */
export declare class ToAbsorbance extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.signal_conversion.to_absorbance";
    readonly paramTypes: {
        readonly is_percent: "bool";
        readonly epsilon: "double";
        readonly clip_negative: "bool";
    };
    constructor(params?: ToAbsorbanceParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of ToAtr; unset values take the native defaults. */
export interface ToAtrParams {
    /** Default 2.42. */
    crystal_index?: number;
    /** Default 1.5. */
    sample_index?: number;
    /** Default 45. */
    angle?: number;
    /** Default 1. */
    reflections?: number;
    /** Default "unpolarized". */
    polarization?: "unpolarized" | "s" | "p";
    /** Default 1. */
    path_length?: number;
}
/** Native `preprocessing.signal_conversion.to_atr` (transformer). Required fit inputs: axis. */
export declare class ToAtr extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.signal_conversion.to_atr";
    readonly paramTypes: {
        readonly crystal_index: "double";
        readonly sample_index: "double";
        readonly angle: "double";
        readonly reflections: "double";
        readonly polarization: "enum";
        readonly path_length: "double";
    };
    constructor(params?: ToAtrParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of Gaussian; unset values take the native defaults. */
export interface GaussianParams {
    /** Default 1. */
    sigma?: number;
    /** Default 0. */
    order?: number;
    /** Default "reflect". */
    mode?: "reflect" | "constant" | "nearest" | "mirror" | "wrap";
    /** Default 0. */
    cval?: number;
    /** Default 4. */
    truncate?: number;
}
/** Native `preprocessing.smoothing.gaussian` (transformer). */
export declare class Gaussian extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.smoothing.gaussian";
    readonly paramTypes: {
        readonly sigma: "double";
        readonly order: "int";
        readonly mode: "enum";
        readonly cval: "double";
        readonly truncate: "double";
    };
    constructor(params?: GaussianParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of FCKStaticTransformer; unset values take the native defaults. */
export interface FCKStaticTransformerParams {
    /** Required. */
    kernel_size?: number;
    /** Required. */
    alphas?: number[];
    /** Required. */
    sigmas?: number[];
    /** Default []. */
    additional_kernel_sizes?: number[];
    /** Default "nearest". */
    mode?: "nearest" | "reflect" | "mirror" | "constant" | "wrap";
    /** Default 3. */
    sigma?: number;
    /** Default "gaussian". */
    kernel?: "gaussian" | "grunwald_letnikov";
    /** Default "none". */
    preset?: "none" | "differint";
}
/** Native `preprocessing.specialized.fck_static` (transformer). */
export declare class FCKStaticTransformer extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.specialized.fck_static";
    readonly paramTypes: {
        readonly kernel_size: "int";
        readonly alphas: "double_array";
        readonly sigmas: "double_array";
        readonly additional_kernel_sizes: "int_array";
        readonly mode: "enum";
        readonly sigma: "double";
        readonly kernel: "enum";
        readonly preset: "enum";
    };
    constructor(params?: FCKStaticTransformerParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of DirectStandardization; unset values take the native defaults. */
export interface DirectStandardizationParams {
    /** Default true. */
    fit_intercept?: boolean;
    /** Default 0. */
    ridge?: number;
}
/** Native `preprocessing.transfer.direct_standardization` (transformer). Required fit inputs: target_domain. */
export declare class DirectStandardization extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.transfer.direct_standardization";
    readonly paramTypes: {
        readonly fit_intercept: "bool";
        readonly ridge: "double";
    };
    constructor(params?: DirectStandardizationParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of PiecewiseDirectStandardization; unset values take the native defaults. */
export interface PiecewiseDirectStandardizationParams {
    /** Default 5. */
    window_size?: number;
    /** Default true. */
    fit_intercept?: boolean;
    /** Default 0. */
    ridge?: number;
}
/** Native `preprocessing.transfer.piecewise_direct_standardization` (transformer). Required fit inputs: target_domain. */
export declare class PiecewiseDirectStandardization extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.transfer.piecewise_direct_standardization";
    readonly paramTypes: {
        readonly window_size: "int";
        readonly fit_intercept: "bool";
        readonly ridge: "double";
    };
    constructor(params?: PiecewiseDirectStandardizationParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of RobustDirectStandardization; unset values take the native defaults. */
export interface RobustDirectStandardizationParams {
    /** Default true. */
    fit_intercept?: boolean;
    /** Default 0. */
    ridge?: number;
    /** Default 0.9. */
    trim_quantile?: number;
    /** Default 3. */
    max_iter?: number;
}
/** Native `preprocessing.transfer.robust_direct_standardization` (transformer). Required fit inputs: target_domain. */
export declare class RobustDirectStandardization extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.transfer.robust_direct_standardization";
    readonly paramTypes: {
        readonly fit_intercept: "bool";
        readonly ridge: "double";
        readonly trim_quantile: "double";
        readonly max_iter: "int";
    };
    constructor(params?: RobustDirectStandardizationParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of SlopeBiasCorrection; unset values take the native defaults. */
export interface SlopeBiasCorrectionParams {
}
/** Native `preprocessing.transfer.slope_bias` (transformer). */
export declare class SlopeBiasCorrection extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.transfer.slope_bias";
    readonly paramTypes: {};
    constructor(params?: SlopeBiasCorrectionParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of Haar; unset values take the native defaults. */
export interface HaarParams {
}
/** Native `preprocessing.wavelets.haar` (transformer). */
export declare class Haar extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.wavelets.haar";
    readonly paramTypes: {};
    constructor(params?: HaarParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of Wavelet; unset values take the native defaults. */
export interface WaveletParams {
    /** Default "haar". */
    family?: "haar" | "db4" | "sym4" | "coif1" | "db2";
    /** Default "periodization". */
    mode?: "periodization" | "symmetric" | "zero" | "reflect";
}
/** Native `preprocessing.wavelets.wavelet` (transformer). */
export declare class Wavelet extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.wavelets.wavelet";
    readonly paramTypes: {
        readonly family: "enum";
        readonly mode: "enum";
    };
    constructor(params?: WaveletParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of WaveletDenoise; unset values take the native defaults. */
export interface WaveletDenoiseParams {
    /** Default "db4". */
    family?: "haar" | "db4" | "sym4" | "coif1" | "db2";
    /** Default "periodization". */
    mode?: "periodization" | "symmetric" | "zero" | "reflect";
    /** Default 3. */
    level?: number;
    /** Default "soft". */
    threshold_mode?: "soft" | "hard";
    /** Default "median". */
    noise_estimator?: "median" | "std";
    /** Default 0.6745. */
    mad_divisor?: number;
    /** Default false. */
    exclude_zero_details?: boolean;
    /** Default "none". */
    preset?: "none" | "skimage";
}
/** Native `preprocessing.wavelets.wavelet_denoise` (transformer). */
export declare class WaveletDenoise extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.wavelets.wavelet_denoise";
    readonly paramTypes: {
        readonly family: "enum";
        readonly mode: "enum";
        readonly level: "int";
        readonly threshold_mode: "enum";
        readonly noise_estimator: "enum";
        readonly mad_divisor: "double";
        readonly exclude_zero_details: "bool";
        readonly preset: "enum";
    };
    constructor(params?: WaveletDenoiseParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of WaveletFeatures; unset values take the native defaults. */
export interface WaveletFeaturesParams {
    /** Default "haar". */
    family?: "haar" | "db4" | "sym4" | "coif1" | "db2";
    /** Default "periodization". */
    mode?: "periodization" | "symmetric" | "zero" | "reflect";
    /** Default 3. */
    max_level?: number;
    /** Default "energy". */
    entropy?: "energy" | "histogram";
    /** Default 0. */
    n_coeffs_per_level?: number;
}
/** Native `preprocessing.wavelets.wavelet_features` (transformer). */
export declare class WaveletFeatures extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.wavelets.wavelet_features";
    readonly paramTypes: {
        readonly family: "enum";
        readonly mode: "enum";
        readonly max_level: "int";
        readonly entropy: "enum";
        readonly n_coeffs_per_level: "int";
    };
    constructor(params?: WaveletFeaturesParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of WaveletPCA; unset values take the native defaults. */
export interface WaveletPCAParams {
    /** Default "haar". */
    family?: "haar" | "db4" | "sym4" | "coif1" | "db2";
    /** Default "periodization". */
    mode?: "periodization" | "symmetric" | "zero" | "reflect";
    /** Default 2. */
    max_level?: number;
    /** Default 5. */
    n_components?: number;
    /** Default false. */
    per_level?: boolean;
    /** Default false. */
    whiten?: boolean;
}
/** Native `preprocessing.wavelets.wavelet_pca` (transformer). */
export declare class WaveletPCA extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.wavelets.wavelet_pca";
    readonly paramTypes: {
        readonly family: "enum";
        readonly mode: "enum";
        readonly max_level: "int";
        readonly n_components: "double";
        readonly per_level: "bool";
        readonly whiten: "bool";
    };
    constructor(params?: WaveletPCAParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of WaveletSVD; unset values take the native defaults. */
export interface WaveletSVDParams {
    /** Default "haar". */
    family?: "haar" | "db4" | "sym4" | "coif1" | "db2";
    /** Default "periodization". */
    mode?: "periodization" | "symmetric" | "zero" | "reflect";
    /** Default 2. */
    max_level?: number;
    /** Default 5. */
    n_components?: number;
    /** Default false. */
    per_level?: boolean;
}
/** Native `preprocessing.wavelets.wavelet_svd` (transformer). */
export declare class WaveletSVD extends NativeEstimator implements Transformer {
    readonly methodId = "preprocessing.wavelets.wavelet_svd";
    readonly paramTypes: {
        readonly family: "enum";
        readonly mode: "enum";
        readonly max_level: "int";
        readonly n_components: "double";
        readonly per_level: "bool";
    };
    constructor(params?: WaveletSVDParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of BiPLS; unset values take the native defaults. */
export interface BiPLSParams {
    /** Default 10. */
    n_components?: number;
    /** Default 10. */
    n_intervals?: number;
    /** Default 1. */
    min_intervals?: number;
    /** Default 3. */
    cv?: number;
    /** Default "nipals_segments". */
    procedure?: "nipals_segments" | "simpls_stepwise";
    /** Default "minimum". */
    component_selection?: "minimum" | "wold" | "fixed";
    /** Default 30. */
    max_steps?: number;
    /** Default false. */
    full_path?: boolean;
    /** Default "rmse". */
    scoring?: "rmse" | "r2";
    /** Default "union". */
    combination_method?: "union" | "best";
    /** Default "none". */
    preset?: "none" | "mdatools";
}
/** Native `selection.bipls` (selector). */
export declare class BiPLS extends NativeEstimator implements Selector {
    readonly methodId = "selection.bipls";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly n_intervals: "int";
        readonly min_intervals: "int";
        readonly cv: "int";
        readonly procedure: "enum";
        readonly component_selection: "enum";
        readonly max_steps: "int";
        readonly full_path: "bool";
        readonly scoring: "enum";
        readonly combination_method: "enum";
        readonly preset: "enum";
    };
    constructor(params?: BiPLSParams);
    transform(X: Matrix): Matrix;
    selectedIndices(): number[];
}
/** Parameters of BVE; unset values take the native defaults. */
export interface BVEParams {
    /** Default 10. */
    n_components?: number;
    /** Default 0.75. */
    ratio?: number;
    /** Default 1. */
    vip_threshold?: number;
    /** Default 0. */
    seed?: number;
}
/** Native `selection.bve` (selector). */
export declare class BVE extends NativeEstimator implements Selector {
    readonly methodId = "selection.bve";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly ratio: "double";
        readonly vip_threshold: "double";
        readonly seed: "int";
    };
    constructor(params?: BVEParams);
    transform(X: Matrix): Matrix;
    selectedIndices(): number[];
}
/** Parameters of CARS; unset values take the native defaults. */
export interface CARSParams {
    /** Default 2. */
    n_components?: number;
    /** Default 5. */
    n_folds?: number;
    /** Default "center". */
    pretreatment?: "center" | "autoscaling";
    /** Default 50. */
    n_runs?: number;
    /** Default "one_sd". */
    lv_rule?: "one_sd" | "minimum";
    /** Default "sorted". */
    cv_order?: "sorted" | "random" | "original";
    /** Default 0. */
    seed?: number;
    /** Default "single_chain". */
    procedure?: "single_chain" | "independent_fixed_size_chains" | "replicate_path";
    /** Default 0. */
    top_k?: number;
    /** Default 100. */
    n_sample_runs?: number;
    /** Default 20. */
    n_cars_runs?: number;
    /** Default 0.9. */
    fit_samples_ratio?: number;
    /** Default 100. */
    max_iter?: number;
    /** Default 50. */
    n_monte_carlo?: number;
    /** Default 1. */
    n_variables_ratio_start?: number;
    /** Default 0. */
    n_variables_ratio_end?: number;
    /** Default "none". */
    preset?: "none" | "auswahl_0_9" | "carsalgo_0_5" | "carsalgo_0_5_no_plot";
}
/** Native `selection.cars` (selector). */
export declare class CARS extends NativeEstimator implements Selector {
    readonly methodId = "selection.cars";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly n_folds: "int";
        readonly pretreatment: "enum";
        readonly n_runs: "int";
        readonly lv_rule: "enum";
        readonly cv_order: "enum";
        readonly seed: "int";
        readonly procedure: "enum";
        readonly top_k: "int";
        readonly n_sample_runs: "int";
        readonly n_cars_runs: "int";
        readonly fit_samples_ratio: "double";
        readonly max_iter: "int";
        readonly n_monte_carlo: "int";
        readonly n_variables_ratio_start: "double";
        readonly n_variables_ratio_end: "double";
        readonly preset: "enum";
    };
    constructor(params?: CARSParams);
    transform(X: Matrix): Matrix;
    selectedIndices(): number[];
}
/** Parameters of EMCUVE; unset values take the native defaults. */
export interface EMCUVEParams {
    /** Default 2. */
    n_components?: number;
    /** Default 0. */
    noise_features?: number;
    /** Default 1e-10. */
    noise_scale?: number;
    /** Optional: unset by default. */
    noise_seed?: number;
    /** Default 10. */
    n_ensembles?: number;
    /** Default 0.5. */
    vote_threshold?: number;
    /** Default 0. */
    sample_size?: number;
    /** Default 100. */
    n_runs?: number;
    /** Default "abs_max". */
    threshold_mode?: "abs_max" | "max_abs";
}
/** Native `selection.emcuve` (selector). */
export declare class EMCUVE extends NativeEstimator implements Selector {
    readonly methodId = "selection.emcuve";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly noise_features: "int";
        readonly noise_scale: "double";
        readonly noise_seed: "int";
        readonly n_ensembles: "int";
        readonly vote_threshold: "double";
        readonly sample_size: "int";
        readonly n_runs: "int";
        readonly threshold_mode: "enum";
    };
    constructor(params?: EMCUVEParams);
    transform(X: Matrix): Matrix;
    selectedIndices(): number[];
}
/** Parameters of EnplsFs; unset values take the native defaults. */
export interface EnplsFsParams {
    /** Required. */
    top_k?: number;
    /** Default 0. */
    max_components?: number;
    /** Default 5. */
    cv_folds?: number;
    /** Default 500. */
    n_runs?: number;
    /** Default 0.8. */
    ratio?: number;
    /** Default "mc". */
    resampling?: "mc" | "boot";
    /** Default 0. */
    seed?: number;
}
/** Native `selection.enpls_fs` (selector). */
export declare class EnplsFs extends NativeEstimator implements Selector {
    readonly methodId = "selection.enpls_fs";
    readonly paramTypes: {
        readonly top_k: "int";
        readonly max_components: "int";
        readonly cv_folds: "int";
        readonly n_runs: "int";
        readonly ratio: "double";
        readonly resampling: "enum";
        readonly seed: "int";
    };
    constructor(params?: EnplsFsParams);
    transform(X: Matrix): Matrix;
    selectedIndices(): number[];
}
/** Parameters of GA; unset values take the native defaults. */
export interface GAParams {
    /** Default "autoscaling". */
    autoscaling?: "raw" | "center" | "autoscaling";
    /** Default 5. */
    n_deletion_groups?: number;
    /** Default 30. */
    population_size?: number;
    /** Default 5. */
    initial_variables_mean?: number;
    /** Default 30. */
    max_variables?: number;
    /** Default 0.01. */
    mutation_probability?: number;
    /** Default 0.5. */
    crossover_probability?: number;
    /** Default 100. */
    backward_frequency?: number;
    /** Default 100. */
    n_runs?: number;
    /** Default 15. */
    max_components?: number;
    /** Default 200. */
    n_evaluations?: number;
    /** Default 0. */
    seed?: number;
    /** Default "hybrid_stepwise". */
    procedure?: "hybrid_stepwise" | "elitist_binary";
    /** Default 100. */
    binary_population_size?: number;
    /** Default 5. */
    generations?: number;
    /** Default 10. */
    zero_to_one_ratio?: number;
    /** Default "none". */
    preset?: "none" | "plsvarsel";
}
/** Native `selection.ga` (selector). */
export declare class GA extends NativeEstimator implements Selector {
    readonly methodId = "selection.ga";
    readonly paramTypes: {
        readonly autoscaling: "enum";
        readonly n_deletion_groups: "int";
        readonly population_size: "int";
        readonly initial_variables_mean: "double";
        readonly max_variables: "int";
        readonly mutation_probability: "double";
        readonly crossover_probability: "double";
        readonly backward_frequency: "int";
        readonly n_runs: "int";
        readonly max_components: "int";
        readonly n_evaluations: "int";
        readonly seed: "int";
        readonly procedure: "enum";
        readonly binary_population_size: "int";
        readonly generations: "int";
        readonly zero_to_one_ratio: "int";
        readonly preset: "enum";
    };
    constructor(params?: GAParams);
    transform(X: Matrix): Matrix;
    selectedIndices(): number[];
}
/** Parameters of IntervalGenerator; unset values take the native defaults. */
export interface IntervalGeneratorParams {
    /** Default 32. */
    interval_size?: number;
    /** Default 0. */
    step?: number;
}
/** Native `selection.interval` (transformer). */
export declare class IntervalGenerator extends NativeEstimator implements Transformer {
    readonly methodId = "selection.interval";
    readonly paramTypes: {
        readonly interval_size: "int";
        readonly step: "int";
    };
    constructor(params?: IntervalGeneratorParams);
    transform(X: Matrix): Matrix;
}
/** Parameters of IntervalSelect; unset values take the native defaults. */
export interface IntervalSelectParams {
    /** Default 2. */
    n_components?: number;
    /** Default 10. */
    interval_width?: number;
    /** Default 1. */
    interval_step?: number;
    /** Default 3. */
    cv?: number;
    /** Default "single_window". */
    search?: "single_window" | "forward_stepwise";
    /** Default "minimum". */
    component_selection?: "minimum" | "wold" | "fixed";
    /** Default 1. */
    max_steps?: number;
    /** Default false. */
    full_path?: boolean;
    /** Default "rmse". */
    scoring?: "rmse" | "r2";
    /** Default "union". */
    combination_method?: "union" | "best";
    /** Default "none". */
    preset?: "none" | "mdatools";
}
/** Native `selection.interval_select` (selector). */
export declare class IntervalSelect extends NativeEstimator implements Selector {
    readonly methodId = "selection.interval_select";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly interval_width: "int";
        readonly interval_step: "int";
        readonly cv: "int";
        readonly search: "enum";
        readonly component_selection: "enum";
        readonly max_steps: "int";
        readonly full_path: "bool";
        readonly scoring: "enum";
        readonly combination_method: "enum";
        readonly preset: "enum";
    };
    constructor(params?: IntervalSelectParams);
    transform(X: Matrix): Matrix;
    selectedIndices(): number[];
}
/** Parameters of IPW; unset values take the native defaults. */
export interface IPWParams {
    /** Default 10. */
    n_components?: number;
    /** Default 10. */
    n_iterations?: number;
    /** Default 0.01. */
    threshold?: number;
    /** Default true. */
    scale?: boolean;
    /** Default 0. */
    seed?: number;
}
/** Native `selection.ipw` (selector). */
export declare class IPW extends NativeEstimator implements Selector {
    readonly methodId = "selection.ipw";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly n_iterations: "int";
        readonly threshold: "double";
        readonly scale: "bool";
        readonly seed: "int";
    };
    constructor(params?: IPWParams);
    transform(X: Matrix): Matrix;
    selectedIndices(): number[];
}
/** Parameters of IRF; unset values take the native defaults. */
export interface IRFParams {
    /** Default 10. */
    n_components?: number;
    /** Default "center". */
    pretreatment?: "center" | "autoscaling";
    /** Default 1000. */
    n_iterations?: number;
    /** Default 10. */
    window_size?: number;
    /** Default 20. */
    initial_intervals?: number;
    /** Default 0. */
    seed?: number;
    /** Default "rmsecv_chain". */
    procedure?: "rmsecv_chain" | "mse_chain";
    /** Default 0.3. */
    variance_factor?: number;
    /** Default 3. */
    subset_expansion_factor?: number;
    /** Default 0.1. */
    acceptance_factor?: number;
    /** Default 10. */
    cv?: number;
    /** Default "best_prefix_union". */
    interval_output?: "best_prefix_union" | "greedy_disjoint";
    /** Default 1. */
    n_intervals_to_select?: number;
    /** Default "none". */
    preset?: "none" | "auswahl_0_9" | "auswahl_0_9_center";
}
/** Native `selection.irf` (selector). */
export declare class IRF extends NativeEstimator implements Selector {
    readonly methodId = "selection.irf";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly pretreatment: "enum";
        readonly n_iterations: "int";
        readonly window_size: "int";
        readonly initial_intervals: "int";
        readonly seed: "int";
        readonly procedure: "enum";
        readonly variance_factor: "double";
        readonly subset_expansion_factor: "int";
        readonly acceptance_factor: "double";
        readonly cv: "int";
        readonly interval_output: "enum";
        readonly n_intervals_to_select: "int";
        readonly preset: "enum";
    };
    constructor(params?: IRFParams);
    transform(X: Matrix): Matrix;
    selectedIndices(): number[];
}
/** Parameters of IRIV; unset values take the native defaults. */
export interface IRIVParams {
    /** Default 10. */
    n_components?: number;
    /** Default 5. */
    n_folds?: number;
    /** Default "center". */
    pretreatment?: "center" | "autoscaling";
    /** Default 0. */
    seed?: number;
    /** Default "none". */
    preset?: "none" | "libpls_1_95";
}
/** Native `selection.iriv` (selector). */
export declare class IRIV extends NativeEstimator implements Selector {
    readonly methodId = "selection.iriv";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly n_folds: "int";
        readonly pretreatment: "enum";
        readonly seed: "int";
        readonly preset: "enum";
    };
    constructor(params?: IRIVParams);
    transform(X: Matrix): Matrix;
    selectedIndices(): number[];
}
/** Parameters of PSO; unset values take the native defaults. */
export interface PSOParams {
    /** Default 2. */
    n_components?: number;
    /** Default 30. */
    n_swarm?: number;
    /** Default 50. */
    n_iterations?: number;
    /** Default 0.729. */
    w?: number;
    /** Default 1.494. */
    c1?: number;
    /** Default 1.494. */
    c2?: number;
    /** Default 4. */
    v_max?: number;
    /** Default 3. */
    cv?: number;
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `selection.pso` (selector). */
export declare class PSO extends NativeEstimator implements Selector {
    readonly methodId = "selection.pso";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly n_swarm: "int";
        readonly n_iterations: "int";
        readonly w: "double";
        readonly c1: "double";
        readonly c2: "double";
        readonly v_max: "double";
        readonly cv: "int";
        readonly seed: "int";
    };
    constructor(params?: PSOParams);
    transform(X: Matrix): Matrix;
    selectedIndices(): number[];
}
/** Parameters of RandomFrog; unset values take the native defaults. */
export interface RandomFrogParams {
    /** Required. */
    top_k?: number;
    /** Default 10. */
    n_components?: number;
    /** Default "center". */
    pretreatment?: "center" | "autoscaling";
    /** Default 10000. */
    n_iterations?: number;
    /** Default 2. */
    initial_size?: number;
    /** Default 0. */
    seed?: number;
    /** Default "rmsecv_chain". */
    procedure?: "rmsecv_chain" | "mse_chain";
    /** Default 0.3. */
    variance_factor?: number;
    /** Default 3. */
    subset_expansion_factor?: number;
    /** Default 0.1. */
    acceptance_factor?: number;
    /** Default 3. */
    cv?: number;
    /** Default "none". */
    preset?: "none" | "auswahl_0_9" | "auswahl_0_9_center";
}
/** Native `selection.random_frog` (selector). */
export declare class RandomFrog extends NativeEstimator implements Selector {
    readonly methodId = "selection.random_frog";
    readonly paramTypes: {
        readonly top_k: "int";
        readonly n_components: "int";
        readonly pretreatment: "enum";
        readonly n_iterations: "int";
        readonly initial_size: "int";
        readonly seed: "int";
        readonly procedure: "enum";
        readonly variance_factor: "double";
        readonly subset_expansion_factor: "int";
        readonly acceptance_factor: "double";
        readonly cv: "int";
        readonly preset: "enum";
    };
    constructor(params?: RandomFrogParams);
    transform(X: Matrix): Matrix;
    selectedIndices(): number[];
}
/** Parameters of Randomization; unset values take the native defaults. */
export interface RandomizationParams {
    /** Default 2. */
    n_components?: number;
    /** Default 200. */
    n_permutations?: number;
    /** Optional: unset by default. */
    randomization_seed?: number;
    /** Default 0.05. */
    alpha?: number;
}
/** Native `selection.randomization` (selector). */
export declare class Randomization extends NativeEstimator implements Selector {
    readonly methodId = "selection.randomization";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly n_permutations: "int";
        readonly randomization_seed: "int";
        readonly alpha: "double";
    };
    constructor(params?: RandomizationParams);
    transform(X: Matrix): Matrix;
    selectedIndices(): number[];
}
/** Parameters of REP; unset values take the native defaults. */
export interface REPParams {
    /** Default 10. */
    n_components?: number;
    /** Default 0.75. */
    ratio?: number;
    /** Default 0.5. */
    vip_threshold?: number;
    /** Default 3. */
    n_repeats?: number;
    /** Default 0. */
    seed?: number;
}
/** Native `selection.rep` (selector). */
export declare class REP extends NativeEstimator implements Selector {
    readonly methodId = "selection.rep";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly ratio: "double";
        readonly vip_threshold: "double";
        readonly n_repeats: "int";
        readonly seed: "int";
    };
    constructor(params?: REPParams);
    transform(X: Matrix): Matrix;
    selectedIndices(): number[];
}
/** Parameters of SCARS; unset values take the native defaults. */
export interface SCARSParams {
    /** Default 2. */
    n_components?: number;
    /** Default 5. */
    n_folds?: number;
    /** Default "center". */
    pretreatment?: "center" | "autoscaling";
    /** Default 50. */
    n_loops?: number;
    /** Default 100. */
    n_monte_carlo?: number;
    /** Default 0.7. */
    sample_ratio?: number;
    /** Default "one_sd". */
    lv_rule?: "one_sd" | "minimum";
    /** Default "sorted". */
    cv_order?: "sorted" | "random" | "original";
    /** Default 0. */
    seed?: number;
}
/** Native `selection.scars` (selector). */
export declare class SCARS extends NativeEstimator implements Selector {
    readonly methodId = "selection.scars";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly n_folds: "int";
        readonly pretreatment: "enum";
        readonly n_loops: "int";
        readonly n_monte_carlo: "int";
        readonly sample_ratio: "double";
        readonly lv_rule: "enum";
        readonly cv_order: "enum";
        readonly seed: "int";
    };
    constructor(params?: SCARSParams);
    transform(X: Matrix): Matrix;
    selectedIndices(): number[];
}
/** Parameters of Shaving; unset values take the native defaults. */
export interface ShavingParams {
    /** Default 10. */
    n_components?: number;
    /** Default "SR". */
    method?: "SR" | "VIP" | "sMC" | "LW" | "RC";
    /** Default 0.2. */
    prop?: number;
    /** Default 2. */
    min_left?: number;
    /** Default "CV". */
    comp_type?: "CV" | "max";
    /** Default 10. */
    n_segments?: number;
    /** Default 0. */
    seed?: number;
}
/** Native `selection.shaving` (selector). */
export declare class Shaving extends NativeEstimator implements Selector {
    readonly methodId = "selection.shaving";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly method: "enum";
        readonly prop: "double";
        readonly min_left: "double";
        readonly comp_type: "enum";
        readonly n_segments: "int";
        readonly seed: "int";
    };
    constructor(params?: ShavingParams);
    transform(X: Matrix): Matrix;
    selectedIndices(): number[];
}
/** Parameters of SiPLS; unset values take the native defaults. */
export interface SiPLSParams {
    /** Default 2. */
    n_components?: number;
    /** Default 10. */
    interval_width?: number;
    /** Default 2. */
    combination_size?: number;
    /** Default 3. */
    cv?: number;
}
/** Native `selection.sipls` (selector). */
export declare class SiPLS extends NativeEstimator implements Selector {
    readonly methodId = "selection.sipls";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly interval_width: "int";
        readonly combination_size: "int";
        readonly cv: "int";
    };
    constructor(params?: SiPLSParams);
    transform(X: Matrix): Matrix;
    selectedIndices(): number[];
}
/** Parameters of SPA; unset values take the native defaults. */
export interface SPAParams {
    /** Default -1. */
    validation_fold?: number;
    /** Default 1. */
    m_min?: number;
    /** Default 0. */
    m_max?: number;
    /** Default false. */
    autoscaling?: boolean;
    /** Default true. */
    elimination?: boolean;
    /** Default "qr_prefix_mlr". */
    procedure?: "qr_prefix_mlr" | "fixed_length_pls";
    /** Default 0. */
    top_k?: number;
    /** Default 2. */
    n_components?: number;
    /** Default 5. */
    cv?: number;
    /** Default true. */
    scale?: boolean;
    /** Default "none". */
    preset?: "none" | "auswahl_0_9";
}
/** Native `selection.spa` (selector). */
export declare class SPA extends NativeEstimator implements Selector {
    readonly methodId = "selection.spa";
    readonly paramTypes: {
        readonly validation_fold: "int";
        readonly m_min: "int";
        readonly m_max: "int";
        readonly autoscaling: "bool";
        readonly elimination: "bool";
        readonly procedure: "enum";
        readonly top_k: "int";
        readonly n_components: "int";
        readonly cv: "int";
        readonly scale: "bool";
        readonly preset: "enum";
    };
    constructor(params?: SPAParams);
    transform(X: Matrix): Matrix;
    selectedIndices(): number[];
}
/** Parameters of ST; unset values take the native defaults. */
export interface STParams {
    /** Default 5. */
    n_components?: number;
    /** Default [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]. */
    shrink?: number[];
    /** Default 10. */
    n_segments?: number;
    /** Default 0. */
    seed?: number;
}
/** Native `selection.st` (selector). */
export declare class ST extends NativeEstimator implements Selector {
    readonly methodId = "selection.st";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly shrink: "double_array";
        readonly n_segments: "int";
        readonly seed: "int";
    };
    constructor(params?: STParams);
    transform(X: Matrix): Matrix;
    selectedIndices(): number[];
}
/** Parameters of Stability; unset values take the native defaults. */
export interface StabilityParams {
    /** Required. */
    top_k?: number;
    /** Default 2. */
    n_components?: number;
    /** Default "center". */
    pretreatment?: "center" | "autoscaling";
    /** Default 1000. */
    n_runs?: number;
    /** Default 0.75. */
    ratio?: number;
    /** Default 0. */
    seed?: number;
}
/** Native `selection.stability` (selector). */
export declare class Stability extends NativeEstimator implements Selector {
    readonly methodId = "selection.stability";
    readonly paramTypes: {
        readonly top_k: "int";
        readonly n_components: "int";
        readonly pretreatment: "enum";
        readonly n_runs: "int";
        readonly ratio: "double";
        readonly seed: "int";
    };
    constructor(params?: StabilityParams);
    transform(X: Matrix): Matrix;
    selectedIndices(): number[];
}
/** Parameters of SwpaPLS; unset values take the native defaults. */
export interface SwpaPLSParams {
    /** Default 10. */
    n_components?: number;
    /** Default 1000. */
    n_runs?: number;
    /** Default 0. */
    window_size?: number;
    /** Default 0.75. */
    ratio?: number;
    /** Default 0.05. */
    alpha?: number;
    /** Default "rank_sum". */
    significance_test?: "rank_sum" | "signed_rank";
    /** Default "matched_model". */
    permutation_rule?: "matched_model" | "cumulative_prefixes";
    /** Default 0. */
    seed?: number;
    /** Default "none". */
    preset?: "none" | "plsvarsel";
}
/** Native `selection.swpa_pls` (selector). */
export declare class SwpaPLS extends NativeEstimator implements Selector {
    readonly methodId = "selection.swpa_pls";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly n_runs: "int";
        readonly window_size: "int";
        readonly ratio: "double";
        readonly alpha: "double";
        readonly significance_test: "enum";
        readonly permutation_rule: "enum";
        readonly seed: "int";
        readonly preset: "enum";
    };
    constructor(params?: SwpaPLSParams);
    transform(X: Matrix): Matrix;
    selectedIndices(): number[];
}
/** Parameters of T2; unset values take the native defaults. */
export interface T2Params {
    /** Default 10. */
    n_components?: number;
    /** Default [0.2, 0.15, 0.1, 0.05, 0.01]. */
    alpha_thresholds?: number[];
    /** Default 0.75. */
    ratio?: number;
    /** Default 0. */
    seed?: number;
}
/** Native `selection.t2` (selector). */
export declare class T2 extends NativeEstimator implements Selector {
    readonly methodId = "selection.t2";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly alpha_thresholds: "double_array";
        readonly ratio: "double";
        readonly seed: "int";
    };
    constructor(params?: T2Params);
    transform(X: Matrix): Matrix;
    selectedIndices(): number[];
}
/** Parameters of UVE; unset values take the native defaults. */
export interface UVEParams {
    /** Default 2. */
    n_components?: number;
    /** Default 0. */
    noise_features?: number;
    /** Default 1e-10. */
    noise_scale?: number;
    /** Optional: unset by default. */
    noise_seed?: number;
    /** Default 0. */
    min_features?: number;
    /** Default 0. */
    cv?: number;
    /** Default "plan". */
    resampling?: "plan" | "monte_carlo";
    /** Default 3. */
    n_runs?: number;
    /** Default 0.75. */
    ratio?: number;
    /** Default -1. */
    stability_threshold?: number;
    /** Default false. */
    small_support_fallback?: boolean;
    /** Default -1. */
    threshold_percentile?: number;
    /** Default "none". */
    preset?: "none" | "plsvarsel";
}
/** Native `selection.uve` (selector). */
export declare class UVE extends NativeEstimator implements Selector {
    readonly methodId = "selection.uve";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly noise_features: "int";
        readonly noise_scale: "double";
        readonly noise_seed: "int";
        readonly min_features: "int";
        readonly cv: "int";
        readonly resampling: "enum";
        readonly n_runs: "int";
        readonly ratio: "double";
        readonly stability_threshold: "double";
        readonly small_support_fallback: "bool";
        readonly threshold_percentile: "double";
        readonly preset: "enum";
    };
    constructor(params?: UVEParams);
    transform(X: Matrix): Matrix;
    selectedIndices(): number[];
}
/** Parameters of VariableSelect; unset values take the native defaults. */
export interface VariableSelectParams {
    /** Required. */
    top_k?: number;
    /** Default 2. */
    n_components?: number;
    /** Default "vip". */
    rank_method?: "vip" | "coefficient" | "selectivity_ratio";
}
/** Native `selection.variable_select` (selector). */
export declare class VariableSelect extends NativeEstimator implements Selector {
    readonly methodId = "selection.variable_select";
    readonly paramTypes: {
        readonly top_k: "int";
        readonly n_components: "int";
        readonly rank_method: "enum";
    };
    constructor(params?: VariableSelectParams);
    transform(X: Matrix): Matrix;
    selectedIndices(): number[];
}
/** Parameters of VIPSPA; unset values take the native defaults. */
export interface VIPSPAParams {
    /** Default 2. */
    n_components?: number;
    /** Default 1. */
    vip_threshold?: number;
    /** Default -1. */
    validation_fold?: number;
    /** Default 1. */
    m_min?: number;
    /** Default 0. */
    m_max?: number;
    /** Default false. */
    autoscaling?: boolean;
    /** Default true. */
    elimination?: boolean;
    /** Default "qr_prefix_mlr". */
    procedure?: "qr_prefix_mlr" | "fixed_length_pls";
    /** Default 0. */
    top_k?: number;
    /** Default 5. */
    cv?: number;
    /** Default true. */
    scale?: boolean;
    /** Default "none". */
    preset?: "none" | "auswahl_0_9";
}
/** Native `selection.vip_spa` (selector). */
export declare class VIPSPA extends NativeEstimator implements Selector {
    readonly methodId = "selection.vip_spa";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly vip_threshold: "double";
        readonly validation_fold: "int";
        readonly m_min: "int";
        readonly m_max: "int";
        readonly autoscaling: "bool";
        readonly elimination: "bool";
        readonly procedure: "enum";
        readonly top_k: "int";
        readonly cv: "int";
        readonly scale: "bool";
        readonly preset: "enum";
    };
    constructor(params?: VIPSPAParams);
    transform(X: Matrix): Matrix;
    selectedIndices(): number[];
}
/** Parameters of VISSA; unset values take the native defaults. */
export interface VISSAParams {
    /** Default 10. */
    n_components?: number;
    /** Default 5. */
    n_folds?: number;
    /** Default "center". */
    pretreatment?: "center" | "autoscaling";
    /** Default 5000. */
    n_submodels?: number;
    /** Default 0.05. */
    ratio?: number;
    /** Default 0. */
    seed?: number;
    /** Default "nested_shrinking_rounds". */
    procedure?: "nested_shrinking_rounds" | "frequency_top_k";
    /** Default 0. */
    top_k?: number;
    /** Default 100. */
    max_iter?: number;
    /** Default "none". */
    preset?: "none" | "auswahl_0_9" | "auswahl_0_9_center";
}
/** Native `selection.vissa` (selector). */
export declare class VISSA extends NativeEstimator implements Selector {
    readonly methodId = "selection.vissa";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly n_folds: "int";
        readonly pretreatment: "enum";
        readonly n_submodels: "int";
        readonly ratio: "double";
        readonly seed: "int";
        readonly procedure: "enum";
        readonly top_k: "int";
        readonly max_iter: "int";
        readonly preset: "enum";
    };
    constructor(params?: VISSAParams);
    transform(X: Matrix): Matrix;
    selectedIndices(): number[];
}
/** Parameters of WVC; unset values take the native defaults. */
export interface WVCParams {
    /** Required. */
    top_k?: number;
    /** Default 2. */
    n_components?: number;
    /** Default true. */
    normalize?: boolean;
}
/** Native `selection.wvc` (selector). */
export declare class WVC extends NativeEstimator implements Selector {
    readonly methodId = "selection.wvc";
    readonly paramTypes: {
        readonly top_k: "int";
        readonly n_components: "int";
        readonly normalize: "bool";
    };
    constructor(params?: WVCParams);
    transform(X: Matrix): Matrix;
    selectedIndices(): number[];
}
/** Parameters of WVCThreshold; unset values take the native defaults. */
export interface WVCThresholdParams {
    /** Default 2. */
    n_components?: number;
    /** Default true. */
    normalize?: boolean;
    /** Default 0.5. */
    threshold?: number;
}
/** Native `selection.wvc_threshold` (selector). */
export declare class WVCThreshold extends NativeEstimator implements Selector {
    readonly methodId = "selection.wvc_threshold";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly normalize: "bool";
        readonly threshold: "double";
    };
    constructor(params?: WVCThresholdParams);
    transform(X: Matrix): Matrix;
    selectedIndices(): number[];
}
/** Parameters of BinnedStratifiedGroupKFold; unset values take the native defaults. */
export interface BinnedStratifiedGroupKFoldParams {
    /** Default 5. */
    n_splits?: number;
    /** Default 5. */
    n_bins?: number;
    /** Default "uniform". */
    strategy?: "uniform" | "quantile" | "kmeans";
    /** Default true. */
    shuffle?: boolean;
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `splitters.binned_strat_group_kfold` (splitter). Required inputs: y, groups. */
export declare class BinnedStratifiedGroupKFold extends NativeProcedure implements Splitter {
    readonly methodId = "splitters.binned_strat_group_kfold";
    readonly paramTypes: {
        readonly n_splits: "int";
        readonly n_bins: "int";
        readonly strategy: "enum";
        readonly shuffle: "bool";
        readonly seed: "int";
    };
    constructor(params?: BinnedStratifiedGroupKFoldParams);
    split(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, groups?: number[]): Fold[];
}
/** Parameters of KBinsStratified; unset values take the native defaults. */
export interface KBinsStratifiedParams {
    /** Default 0.25. */
    test_size?: number;
    /** Optional: unset by default. */
    seed?: number;
    /** Default 5. */
    n_bins?: number;
    /** Default "uniform". */
    strategy?: "uniform" | "quantile" | "kmeans";
}
/** Native `splitters.kbins_stratified` (splitter). Required inputs: y. */
export declare class KBinsStratified extends NativeProcedure implements Splitter {
    readonly methodId = "splitters.kbins_stratified";
    readonly paramTypes: {
        readonly test_size: "double";
        readonly seed: "int";
        readonly n_bins: "int";
        readonly strategy: "enum";
    };
    constructor(params?: KBinsStratifiedParams);
    split(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, groups?: number[]): Fold[];
}
/** Parameters of KennardStone; unset values take the native defaults. */
export interface KennardStoneParams {
    /** Optional: unset by default. */
    test_size?: number;
    /** Optional: unset by default. */
    n_train?: number;
    /** Default "euclidean". */
    metric?: "euclidean" | "manhattan" | "cosine";
    /** Default 0. */
    pca_components?: number;
}
/** Native `splitters.kennard_stone` (splitter). */
export declare class KennardStone extends NativeProcedure implements Splitter {
    readonly methodId = "splitters.kennard_stone";
    readonly paramTypes: {
        readonly test_size: "double";
        readonly n_train: "int";
        readonly metric: "enum";
        readonly pca_components: "int";
    };
    constructor(params?: KennardStoneParams);
    split(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, groups?: number[]): Fold[];
}
/** Parameters of KMeans; unset values take the native defaults. */
export interface KMeansParams {
    /** Default 0.25. */
    test_size?: number;
    /** Optional: unset by default. */
    seed?: number;
    /** Default 100. */
    max_iter?: number;
    /** Default "euclidean". */
    metric?: "euclidean" | "manhattan" | "cosine";
    /** Default 0. */
    pca_components?: number;
}
/** Native `splitters.kmeans` (splitter). */
export declare class KMeans extends NativeProcedure implements Splitter {
    readonly methodId = "splitters.kmeans";
    readonly paramTypes: {
        readonly test_size: "double";
        readonly seed: "int";
        readonly max_iter: "int";
        readonly metric: "enum";
        readonly pca_components: "int";
    };
    constructor(params?: KMeansParams);
    split(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, groups?: number[]): Fold[];
}
/** Parameters of SPlitSplitter; unset values take the native defaults. */
export interface SPlitSplitterParams {
    /** Default 0.25. */
    test_size?: number;
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `splitters.split_splitter` (splitter). */
export declare class SPlitSplitter extends NativeProcedure implements Splitter {
    readonly methodId = "splitters.split_splitter";
    readonly paramTypes: {
        readonly test_size: "double";
        readonly seed: "int";
    };
    constructor(params?: SPlitSplitterParams);
    split(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, groups?: number[]): Fold[];
}
/** Parameters of SPXY; unset values take the native defaults. */
export interface SPXYParams {
    /** Default 0.25. */
    test_size?: number;
    /** Default "euclidean". */
    metric?: "euclidean" | "manhattan" | "cosine";
    /** Default 0. */
    pca_components?: number;
}
/** Native `splitters.spxy` (splitter). Required inputs: y. */
export declare class SPXY extends NativeProcedure implements Splitter {
    readonly methodId = "splitters.spxy";
    readonly paramTypes: {
        readonly test_size: "double";
        readonly metric: "enum";
        readonly pca_components: "int";
    };
    constructor(params?: SPXYParams);
    split(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, groups?: number[]): Fold[];
}
/** Parameters of SPXYFold; unset values take the native defaults. */
export interface SPXYFoldParams {
    /** Default 5. */
    n_splits?: number;
    /** Default "euclidean". */
    y_metric?: "x_only" | "euclidean" | "hamming";
    /** Default "euclidean". */
    metric?: "euclidean" | "manhattan" | "cosine";
    /** Default 0. */
    pca_components?: number;
}
/** Native `splitters.spxy_fold` (splitter). Required inputs: y. */
export declare class SPXYFold extends NativeProcedure implements Splitter {
    readonly methodId = "splitters.spxy_fold";
    readonly paramTypes: {
        readonly n_splits: "int";
        readonly y_metric: "enum";
        readonly metric: "enum";
        readonly pca_components: "int";
    };
    constructor(params?: SPXYFoldParams);
    split(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, groups?: number[]): Fold[];
}
/** Parameters of SPXYGroupFold; unset values take the native defaults. */
export interface SPXYGroupFoldParams {
    /** Default 5. */
    n_splits?: number;
    /** Default "euclidean". */
    y_metric?: "x_only" | "euclidean" | "hamming";
    /** Default "mean". */
    aggregation?: "mean" | "median";
    /** Default "euclidean". */
    metric?: "euclidean" | "manhattan" | "cosine";
    /** Default 0. */
    pca_components?: number;
    /** Default 0. */
    test_size?: number;
}
/** Native `splitters.spxy_g_fold` (splitter). Required inputs: y, groups. */
export declare class SPXYGroupFold extends NativeProcedure implements Splitter {
    readonly methodId = "splitters.spxy_g_fold";
    readonly paramTypes: {
        readonly n_splits: "int";
        readonly y_metric: "enum";
        readonly aggregation: "enum";
        readonly metric: "enum";
        readonly pca_components: "int";
        readonly test_size: "double";
    };
    constructor(params?: SPXYGroupFoldParams);
    split(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, groups?: number[]): Fold[];
}
/** Parameters of SystematicCircular; unset values take the native defaults. */
export interface SystematicCircularParams {
    /** Default 0.25. */
    test_size?: number;
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `splitters.systematic_circular` (splitter). Required inputs: y. */
export declare class SystematicCircular extends NativeProcedure implements Splitter {
    readonly methodId = "splitters.systematic_circular";
    readonly paramTypes: {
        readonly test_size: "double";
        readonly seed: "int";
    };
    constructor(params?: SystematicCircularParams);
    split(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, groups?: number[]): Fold[];
}
/** Parameters of ConcentrationSampler; unset values take the native defaults. */
export interface ConcentrationSamplerParams {
    /** Default "dirichlet". */
    law?: "dirichlet" | "uniform" | "lognormal" | "logistic_normal";
    /** Required. */
    n_samples?: number;
    /** Default []. */
    correlation?: number[];
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `utilities.concentration_sampler` (generic). */
export declare class ConcentrationSampler extends NativeProcedure implements Procedure {
    readonly methodId = "utilities.concentration_sampler";
    readonly paramTypes: {
        readonly law: "enum";
        readonly n_samples: "int";
        readonly correlation: "double_array";
        readonly seed: "int";
    };
    constructor(params?: ConcentrationSamplerParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of FiniteColumnQuantiles; unset values take the native defaults. */
export interface FiniteColumnQuantilesParams {
    /** Required. */
    probabilities?: number[];
}
/** Native `utilities.finite_column_quantiles` (generic). */
export declare class FiniteColumnQuantiles extends NativeProcedure implements Procedure {
    readonly methodId = "utilities.finite_column_quantiles";
    readonly paramTypes: {
        readonly probabilities: "double_array";
    };
    constructor(params?: FiniteColumnQuantilesParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of HotellingT2; unset values take the native defaults. */
export interface HotellingT2Params {
    /** Default 5. */
    n_components?: number;
    /** Default 0.05. */
    alpha?: number;
}
/** Native `utilities.hotelling_t2` (generic). */
export declare class HotellingT2 extends NativeProcedure implements Procedure {
    readonly methodId = "utilities.hotelling_t2";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly alpha: "double";
    };
    constructor(params?: HotellingT2Params);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of Moments; unset values take the native defaults. */
export interface MomentsParams {
}
/** Native `utilities.moments` (generic). Required inputs: y. */
export declare class Moments extends NativeProcedure implements Procedure {
    readonly methodId = "utilities.moments";
    readonly paramTypes: {};
    constructor(params?: MomentsParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of QResiduals; unset values take the native defaults. */
export interface QResidualsParams {
    /** Default 5. */
    n_components?: number;
    /** Default 0.05. */
    alpha?: number;
    /** Default "none". */
    preset?: "none" | "specproc";
}
/** Native `utilities.q_residuals` (generic). */
export declare class QResiduals extends NativeProcedure implements Procedure {
    readonly methodId = "utilities.q_residuals";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly alpha: "double";
        readonly preset: "enum";
    };
    constructor(params?: QResidualsParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of RaggedSummary; unset values take the native defaults. */
export interface RaggedSummaryParams {
    /** Required. */
    offsets?: number[];
    /** Default []. */
    presence?: number[];
    /** Default []. */
    time_coordinates?: number[];
    /** Default "reject". */
    missing_policy?: "reject" | "zero_with_indicator";
    /** Default []. */
    statistics?: number[];
    /** Default true. */
    include_length?: boolean;
    /** Default true. */
    include_duration?: boolean;
    /** Default true. */
    include_presence?: boolean;
    /** Default 1. */
    min_observations?: number;
    /** Default []. */
    channel_bounds?: number[];
}
/** Native `utilities.ragged_summary` (generic). */
export declare class RaggedSummary extends NativeProcedure implements Procedure {
    readonly methodId = "utilities.ragged_summary";
    readonly paramTypes: {
        readonly offsets: "int_array";
        readonly presence: "int_array";
        readonly time_coordinates: "double_array";
        readonly missing_policy: "enum";
        readonly statistics: "int_array";
        readonly include_length: "bool";
        readonly include_duration: "bool";
        readonly include_presence: "bool";
        readonly min_observations: "int";
        readonly channel_bounds: "double_array";
    };
    constructor(params?: RaggedSummaryParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of SignalTypeDetector; unset values take the native defaults. */
export interface SignalTypeDetectorParams {
    /** Default 0.7. */
    confidence_threshold?: number;
    /** Default "nm". */
    wavelength_unit?: "nm" | "um" | "cm-1";
    /** Default false. */
    include_reason?: boolean;
}
/** Native `utilities.signal_type_detector` (generic). */
export declare class SignalTypeDetector extends NativeProcedure implements Procedure {
    readonly methodId = "utilities.signal_type_detector";
    readonly paramTypes: {
        readonly confidence_threshold: "double";
        readonly wavelength_unit: "enum";
        readonly include_reason: "bool";
    };
    constructor(params?: SignalTypeDetectorParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of Sweep; unset values take the native defaults. */
export interface SweepParams {
    /** Default 5. */
    cv?: number;
    /** Default [0.01, 0.1, 1, 10]. */
    ridge_lambdas?: number[];
    /** Default [1, 2, 3, 4, 5]. */
    pls_components?: number[];
    /** Default "ridge". */
    heads?: "ridge" | "pls" | "ridge_pls";
    /** Default false. */
    score_only?: boolean;
    /** Default true. */
    center_x?: boolean;
    /** Default true. */
    scale_x?: boolean;
    /** Default true. */
    center_y?: boolean;
    /** Default true. */
    scale_y?: boolean;
}
/** Native `utilities.sweep` (generic). Required inputs: y. */
export declare class Sweep extends NativeProcedure implements Procedure {
    readonly methodId = "utilities.sweep";
    readonly paramTypes: {
        readonly cv: "int";
        readonly ridge_lambdas: "double_array";
        readonly pls_components: "int_array";
        readonly heads: "enum";
        readonly score_only: "bool";
        readonly center_x: "bool";
        readonly scale_x: "bool";
        readonly center_y: "bool";
        readonly scale_y: "bool";
    };
    constructor(params?: SweepParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of TargetSampler; unset values take the native defaults. */
export interface TargetSamplerParams {
    /** Required. */
    coefficients?: number[];
    /** Default "linear". */
    law?: "linear" | "uniform" | "normal" | "lognormal" | "classes";
    /** Default 0.5. */
    lognormal_sigma?: number;
    /** Default []. */
    target_range?: number[];
    /** Default 0. */
    noise_std?: number;
    /** Default []. */
    thresholds?: number[];
    /** Default []. */
    class_weights?: number[];
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `utilities.target_sampler` (generic). */
export declare class TargetSampler extends NativeProcedure implements Procedure {
    readonly methodId = "utilities.target_sampler";
    readonly paramTypes: {
        readonly coefficients: "double_array";
        readonly law: "enum";
        readonly lognormal_sigma: "double";
        readonly target_range: "double_array";
        readonly noise_std: "double";
        readonly thresholds: "double_array";
        readonly class_weights: "double_array";
        readonly seed: "int";
    };
    constructor(params?: TargetSamplerParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of TransferChoice; unset values take the native defaults. */
export interface TransferChoiceParams {
    /** Default 10. */
    n_components?: number;
    /** Default 1. */
    depth?: number;
    /** Default 5. */
    keep?: number;
    /** Default 0.4. */
    centroid_weight?: number;
    /** Default 0.3. */
    covariance_weight?: number;
    /** Default 0.2. */
    spread_weight?: number;
    /** Default 0.1. */
    evr_weight?: number;
    /** Optional: unset by default. */
    seed?: number;
}
/** Native `utilities.transfer_choice` (generic). Required inputs: target_domain. */
export declare class TransferChoice extends NativeProcedure implements Procedure {
    readonly methodId = "utilities.transfer_choice";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly depth: "int";
        readonly keep: "int";
        readonly centroid_weight: "double";
        readonly covariance_weight: "double";
        readonly spread_weight: "double";
        readonly evr_weight: "double";
        readonly seed: "int";
    };
    constructor(params?: TransferChoiceParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
/** Parameters of TransferMetrics; unset values take the native defaults. */
export interface TransferMetricsParams {
    /** Default 10. */
    n_components?: number;
    /** Default 10. */
    k_neighbors?: number;
    /** Optional: unset by default. */
    seed?: number;
    /** Default false. */
    paired?: boolean;
    /** Default true. */
    compute_trust?: boolean;
}
/** Native `utilities.transfer_metrics` (generic). Required inputs: target_domain. */
export declare class TransferMetrics extends NativeProcedure implements Procedure {
    readonly methodId = "utilities.transfer_metrics";
    readonly paramTypes: {
        readonly n_components: "int";
        readonly k_neighbors: "int";
        readonly seed: "int";
        readonly paired: "bool";
        readonly compute_trust: "bool";
    };
    constructor(params?: TransferMetricsParams);
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
