import type { RolePipeline } from "./rolePipeline.js";
import { type Matrix } from "./types.js";
import type { ModelImportanceOptions, NativeEstimator } from "./estimatorRoles.js";
export type ExplainMethod = "exact_shap" | "permutation_shap" | "kernel_shap" | "lime" | "occlusion" | "gradient";
export type ExplainBaseline = "background" | "mean" | "interpolate";
export type AttributionKind = ExplainMethod | "linear_shap" | "tree_shap";
export interface ExplainOptions {
    /** Default "permutation_shap". */
    method?: ExplainMethod;
    /** Default "background". */
    baseline?: ExplainBaseline;
    /** Antithetic permutation pairs per row (default 10). */
    nPermutations?: number;
    /** Sampled coalitions per row for kernel_shap/lime; 0 = native auto. */
    nCoalitions?: number;
    /** LIME kernel width; <= 0 = native auto. */
    limeKernelWidth?: number;
    /** LIME ridge penalty (default 1). */
    limeRidge?: number;
    /** Upper bound of rows per requested batch (default 4096). */
    maxBatchRows?: number;
    /** Sampling seed, uint64 (default 0): a bigint for the values above Number.MAX_SAFE_INTEGER. */
    seed?: number | bigint;
    /** "gradient" only: relative central-difference step, h_j = gradientStep * s_j (default 1e-3). */
    gradientStep?: number;
}
/** rows: row-major nRows x nFeatures in the explained feature space.
 *  Returns nRows x nOutputs row-major predictions. */
type Predictions = Float64Array | number[];
type PredictionRequest = [rows: Float64Array, nRows: number, nFeatures: number];
export type PredictBatch = (...request: PredictionRequest) => Predictions | Promise<Predictions>;
/** Feature partition: featureGroup[j] in [0, nGroups) for every feature j. */
export interface FeatureGrouping {
    featureGroup: Int32Array;
    nGroups: number;
    /** groupsFromRanges only: source range index per group, -1 for uncovered runs. */
    rangeOfGroup?: Int32Array;
}
export interface ExplainModelInput {
    /** Rows to explain. */
    X: Matrix;
    /** Required for the "background" and "mean" baselines. */
    background?: Matrix;
    /** Omitted = one group per feature. */
    grouping?: FeatureGrouping;
    /** Omitted = inferred by predicting X row 0 once. */
    nOutputs?: number;
    predictBatch: PredictBatch;
    options?: ExplainOptions;
    onProgress?: (doneEvaluations: number, totalEvaluations: number) => void;
    /** Checked between batches; aborts with DOMException "AbortError". */
    signal?: AbortSignal;
}
/** A model whose prediction callback can run inside a synchronous DAG controller. */
export type ExplainModelSyncInput = Omit<ExplainModelInput, "predictBatch"> & {
    predictBatch: (...request: PredictionRequest) => Predictions;
};
export interface AttributionResult {
    kind: AttributionKind;
    /** null for linear/tree. */
    baseline: ExplainBaseline | null;
    exactness: "exact" | "sampled" | "surrogate" | "perturbation";
    additive: boolean;
    groupAggregation: "group_game" | "sum_of_feature_values" | "none";
    nRows: number;
    nGroups: number;
    nOutputs: number;
    nFeatures: number;
    /** [row][group][output] */
    attributions: Float64Array;
    /** [row][output] */
    expected: Float64Array;
    /** [row][output] */
    predictions: Float64Array;
    /** [row][group][output] (permutation only; NaN when a single pair was drawn). */
    stdError: Float64Array | null;
    /** max |prediction - expected - sum(attributions)|; null when not additive. */
    additivityMaxAbsError: number | null;
    /** Model rows evaluated by the host (0 for linear/tree). */
    evaluations: number;
    settings: Record<string, number | string | boolean | null>;
    engine: {
        name: "nirs4all-methods";
        version: string;
        abi: string;
    };
    /** "gradient" only: per-row gradients [row][feature][output]. */
    gradients?: Float64Array;
    /** "gradient" only: mean over the explained rows of the gradients, [feature][output]. */
    meanGradient?: Float64Array;
    /** "gradient" only: absolute finite-difference step of each feature. */
    gradientSteps?: Float64Array;
}
export interface FlatTreeEnsemble {
    /** nTrees + 1 offsets; tree t owns nodes [treeOffsets[t], treeOffsets[t+1]). */
    treeOffsets: number[] | Int32Array;
    feature: Int32Array | number[];
    threshold: Float64Array;
    /** Child indices LOCAL to the tree, -1 for a leaf. */
    left: Int32Array | number[];
    right: Int32Array | number[];
    defaultLeft?: Uint8Array;
    cover: Float64Array;
    /** nNodes * nOutputs leaf values. */
    value: Float64Array;
    nOutputs: number;
    /** 0: x <= threshold goes left (sklearn, LightGBM); 1: x < threshold (XGBoost). */
    decisionType?: 0 | 1;
    baseOffset?: Float64Array;
    /** 1/nTrees for averaging forests, 1 for boosting (default 1). */
    treeScale?: number;
}
/** Tracks WASM heap allocations of one call; free() releases all of them. */
export declare class Arena {
    private readonly ptrs;
    alloc(bytes: number): number;
    /** Copy an integer array into the heap as int64 (BigInt64 under WASM_BIGINT). */
    int64(values: ArrayLike<number>): number;
    f64(values: ArrayLike<number>): number;
    free(): void;
}
export declare function readI64(ptr: number): number;
export declare function checkMatrix(name: string, x: Matrix, allowEmptyRows?: boolean): void;
/** A uint64 seed for an i64 slot. */
export declare function seedValue(seed: number | bigint): bigint;
export declare function checkIntegers(name: string, values: ArrayLike<number>, length: number): void;
/** Explain any model through a native ask/tell session. The host predicts
 *  the requested perturbed rows with predictBatch (sync or async). */
export declare function explainModel(input: ExplainModelInput): Promise<AttributionResult>;
/** Explain a model whose in-process prediction callback returns immediately. */
export declare function explainModelSync(input: ExplainModelSyncInput): AttributionResult;
/** Exact interventional SHAP of an affine model X . coefficients + intercept. */
export declare function linearShap(input: {
    X: Matrix;
    coefficients: Matrix;
    intercept?: Float64Array;
    reference: Float64Array;
    grouping?: FeatureGrouping;
}): AttributionResult;
export declare function explainLinearEstimator(estimator: NativeEstimator, X: Matrix, background: Matrix, featureGroup?: FeatureGrouping): AttributionResult;
export declare function explainLinearPipeline(pipeline: RolePipeline, X: Matrix, background: Matrix, featureGroup?: FeatureGrouping): AttributionResult;
/** @internal Handles stay inside their owning role for the duration of this call. */
export declare function explainFitted(kind: "estimator" | "role_pipeline", handle: number, X: Matrix, background: Matrix, grouping?: FeatureGrouping): AttributionResult;
/** Exact path-dependent TreeSHAP over a generic flat tree ensemble. Grouped
 *  values are sums of per-feature Shapley values, not group-game values. */
export declare function treeShap(input: {
    X: Matrix;
    trees: FlatTreeEnsemble;
    grouping?: FeatureGrouping;
}): AttributionResult;
/** Contiguous fixed-width partition: feature j -> group floor(j / width). */
export declare function groupsFixedWidth(nFeatures: number, width: number): FeatureGrouping;
/** Width of the groups when the user gives none (explain.h): 1 for "linear_shap" and "gradient",
 *  at most 16 groups for "exact_shap", 20 columns for the others when there are more than 20. */
export declare function defaultGroupWidth(method: ExplainMethod | "linear_shap", nFeatures: number): number;
/** Groups of `width` neighbouring columns that never join two sources. sourceStarts holds the first
 *  column of each source, 0 first; empty = one source. */
export declare function groupsBySource(nFeatures: number, width: number, sourceStarts?: ArrayLike<number>): FeatureGrouping;
/** Draw of the background: `count` of the row numbers `rows`, in rising order, or all of them.
 *  The choice does not depend on the order of `rows`, and a larger count keeps the rows of a smaller one. */
export declare function backgroundRows(rows: ArrayLike<number>, count: number, seed?: number | bigint): number[];
/** Affine form f(z) = z . coefficients + intercept: the input of linearShap. */
export interface AffineForm {
    /** nFeatures x nOutputs. */
    coefficients: Matrix;
    intercept: Float64Array;
    /** Mean row of the background. */
    reference: Float64Array;
}
export interface AffineFormInput {
    X: Matrix;
    background: Matrix;
    predictBatch: PredictBatch;
    /** Largest accepted gap, times max(1, largest |prediction| of the output) (default 1e-6). */
    tolerance?: number;
    /** Upper bound of rows per requested batch (default 4096). */
    maxBatchRows?: number;
}
export type AffineFormSyncInput = Omit<AffineFormInput, "predictBatch"> & {
    predictBatch: ExplainModelSyncInput["predictBatch"];
};
/** Affine form of a model known by its predictions only: those of the mean row of the background,
 *  then of this row with one column moved at a time. null when the model does not follow it on
 *  every row of X and background. */
export declare function affineForm(input: AffineFormInput): Promise<AffineForm | null>;
/** affineForm with a prediction callback that returns immediately. */
export declare function affineFormSync(input: AffineFormSyncInput): AffineForm | null;
/** Partition from half-open [start, end) feature-index ranges. Range r becomes
 *  group r; every maximal uncovered run becomes one further group. */
export declare function groupsFromRanges(nFeatures: number, ranges: ReadonlyArray<readonly [number, number]>): FeatureGrouping;
/** Per-group mean |attribution| and mean signed attribution over rows; with
 *  a stdError (permutation SHAP), the Monte-Carlo standard error of the mean
 *  signed attribution sqrt(sum_r se_rg^2) / nRows, else null. */
export declare function summarizeAttributions(result: AttributionResult, outputIndex?: number): {
    meanAbs: Float64Array;
    meanSigned: Float64Array;
    meanSignedStdError: Float64Array | null;
};
/**
 * The rows an explanation session sends to the model for one coalition:
 * every row of X with the features of `absentGroups` filled by the baseline
 * (the session's own native filling code). "background" returns
 * X.rows * background.rows rows (row i, background row b at i * nBackground + b);
 * "mean" and "interpolate" one row per row of X.
 */
export declare function perturbRows(input: {
    X: Matrix;
    background?: Matrix;
    grouping: FeatureGrouping;
    absentGroups: number[];
    baseline: ExplainBaseline;
}): Matrix;
export type ProfileAggregation = "sum" | "mean" | "sum_abs" | "mean_abs" | "max_abs";
/** Native importance profile of a fitted estimator on rows of its input space
 *  (VIP, target-projection selectivity ratio, standardized coefficients). */
export declare function modelImportance(est: NativeEstimator, X: Matrix, options: ModelImportanceOptions): Float64Array;
/** Aggregates a per-feature profile (no NaN; +-inf kept) over a feature grouping. */
export declare function aggregateProfile(values: Float64Array, grouping: FeatureGrouping, rule: ProfileAggregation): Float64Array;
/**
 * Pairwise agreement of m profiles (rows of an m x G matrix, G >= 2, no NaN):
 * Spearman correlation of average ranks (equals scipy.stats.spearmanr; NaN for
 * a constant profile) and the Jaccard overlap of the top-K entries by |value|
 * (lowest index on ties; default K = 10).
 */
export declare function compareProfiles(profiles: Matrix, options?: {
    topK?: number;
}): {
    spearman: Matrix;
    topKJaccard: Matrix;
};
export {};
