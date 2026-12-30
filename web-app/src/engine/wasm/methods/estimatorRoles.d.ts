import { type TypedResultEntry } from "./methodResult.js";
import { type AttributionResult, type FeatureGrouping } from "./explain.js";
import type { Matrix } from "./types.js";
/** Regressor role: Data[n, p] + Target[n, q] -> Prediction[n, q]. */
export interface Regressor {
    predict(X: Matrix): Matrix;
}
/**
 * Classifier role: Data[n, p] + Labels[n] -> class ids and scores. The core
 * works on integer class ids; callers map their own label names.
 */
export interface Classifier {
    /** Class id of each row. */
    predictLabels(X: Matrix): number[];
    /** Method-defined class scores, one column per class in classes() order. */
    decisionFunction(X: Matrix): Matrix;
    /** Fitted class ids, ascending. */
    classes(): number[];
}
/** Classifier that defines class probabilities. */
export interface ProbabilisticClassifier extends Classifier {
    /** Class probabilities, one column per class in classes() order. */
    predictProba(X: Matrix): Matrix;
}
/**
 * Sample-filter role: Data[n, p] (+ Target) -> keep mask[n], train only.
 * Filters on the target read `y` at fit and in getMask; the others ignore it.
 */
export interface SampleFilter {
    /** Keep mask of the rows of X (true keeps the row). */
    getMask(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>): boolean[];
}
/** Transformer role: Data[n, p] (+ Target) -> Data[n, k]. */
export interface Transformer {
    transform(X: Matrix): Matrix;
}
/** Transformer whose `inverseTransform` returns the input of `transform` (column scalers). */
export interface InvertibleTransformer extends Transformer {
    inverseTransform(X: Matrix): Matrix;
}
/** Selector role: Data[n, p] (+ Target) -> the k selected input columns. */
export interface Selector {
    /** Selected columns in ascending input order. */
    transform(X: Matrix): Matrix;
    /** Selected input columns (0-based) in native selection order. */
    selectedIndices(): number[];
}
/** Native parameter types, as published by the manifest. */
export type ParamType = "int" | "double" | "bool" | "enum" | "int_array" | "double_array";
export type ParamValue = number | boolean | string | number[];
type CategoryCodes = number[] | BigInt64Array;
/** Optional fit inputs; the native core refuses those a method does not use. */
export interface FitInputs {
    /**
     * Integer category codes, one per row of X: the first categorical operand of
     * a procedure that declares `labels` (a term, a factor, a partition).
     * Use BigInt64Array for codes outside the safe integer range. A
     * classifier's class ids are the `y` of its fit, not this input.
     */
    labels?: CategoryCodes;
    sampleWeight?: Float64Array | number[];
    /** One category code per row. Use BigInt64Array for the full signed int64 range. */
    groups?: CategoryCodes;
    featureGroups?: number[];
    blocks?: number[];
    axis?: Float64Array | number[];
    XTarget?: Matrix;
    /** One signed fold identifier per row. Use BigInt64Array for exact int64 transport. */
    foldIds?: number[] | BigInt64Array;
    /** ABI 2.28: the measured external parameter of each row (EPO's d), finite. */
    externalParameter?: Float64Array | number[];
    /**
     * ABI 2.29: recorded random draws of a stochastic method, one record per
     * random call in call order, replayed instead of its seeded stream. The
     * native core checks each record against its call.
     */
    draws?: Array<Float64Array | number[]>;
}
export declare function checkKeys(values: object, known: readonly string[], kind: string): void;
/** Runs `fn` with a fresh native context, destroyed afterwards. */
export declare function withContext<T>(fn: (ctx: number) => T): T;
export declare function readI64(ptr: number): number;
export type Alloc = {
    ptr: number;
    free: () => void;
};
/** What the native parameters of a method are made from. */
export type MethodParams = Pick<NativeMethod, "methodId" | "paramTypes" | "params">;
export declare function cString(s: string): Alloc;
/** Validated native parameters of a method; the caller destroys them. */
export declare function nativeParams(ctx: number, method: MethodParams): number;
/**
 * Runs `fn` over an n4m_fit_inputs_v1_t built from the given data. Per-row
 * inputs (y, labels, sampleWeight, groups, foldIds, externalParameter) must have one entry per
 * row of X and per-column inputs (featureGroups, axis) one per column; the
 * lengths are checked here with the argument named, and again natively.
 */
export declare function withFitInputs<T>(X: Matrix, y: Matrix | Float64Array | ArrayLike<number> | undefined, labels: boolean, inputs: FitInputs, fn: (struct: number, hold: (a: Alloc) => number) => T): T;
/** Number of columns that a step gives; "at_most" when the data decide. */
export type OutputColumns = {
    form: "unknown";
} | {
    form: "exact" | "at_most";
    columns: number;
};
/** Parameters of one catalog method (estimator or procedure). */
export declare abstract class NativeMethod {
    /** Catalog method id, for example "models.pls.pls_regression". */
    abstract readonly methodId: string;
    /** Parameter name -> native type. */
    abstract readonly paramTypes: Readonly<Record<string, ParamType>>;
    /** Explicit parameter values (unset ones take the native default). */
    params: Record<string, ParamValue | undefined>;
    /**
     * Columns of X after a step with these parameters, for an X of `nColumns`
     * columns, before any fit. Throws what a fit on that number of columns
     * would also throw, for example too many PLS components.
     */
    outputColumns(nColumns: number): OutputColumns;
    /** Registers a generated class so fromN4me() and methodClass() find it. */
    static register(methodId: string, cls: new () => NativeMethod): void;
}
/**
 * The native manifest: every method's roles, node kinds, fit inputs, conditional
 * input requirements (`required_when`, ABI 2.29) and typed parameters.
 */
export declare function manifest(): {
    abi: string;
    methods: Array<Record<string, unknown>>;
};
/** The generated class of a catalog method id. */
export declare function methodClass(methodId: string): new () => NativeMethod;
/** Base of every generated estimator: parameters, fit and N4ME state. */
export declare abstract class NativeEstimator extends NativeMethod {
    /** True when the fit target is class labels (classifiers). */
    protected readonly labelTarget: boolean;
    private ptr;
    get fitted(): boolean;
    /**
     * Fit on row-major X and the target: responses for a regressor (a vector
     * or a row-major matrix, one row per row of X), integer class ids for a
     * classifier (one per row). Returns this. The fitted state is replaced
     * only when the fit succeeds: a failed refit leaves the previous one.
     */
    fit(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): this;
    /** The value in use of every parameter: of the fitted state, also after fromN4me, else of `params`. */
    getParams(): Record<string, ParamValue>;
    /** True when the fitted state embeds training rows (kernel PLS, GPR-PLS, LW-PLS, ...). */
    containsTrainingRows(): boolean;
    /**
     * Named diagnostics of the last fit (n4m_estimator_fit_result), for
     * example the training loss history of a neural regressor; null when the
     * method keeps none, including after fromN4me (diagnostics are not state).
     */
    fitResult(): Record<string, ProcedureOutput> | null;
    /**
     * Portable fitted state (N4ME bytes), readable by every n4m binding. A
     * state that embeds training rows (containsTrainingRows()) is refused
     * unless `allowTrainingRows` is set: sharing the export shares them.
     */
    toN4me(options?: {
        allowTrainingRows?: boolean;
    }): Uint8Array;
    /** Rebuilds a fitted estimator of the class registered for its method. */
    static fromN4me(payload: Uint8Array): NativeEstimator;
    /**
     * Affine map predict(X) = X B + b of a fitted estimator declaring the
     * native N4M_CAP_AFFINE capability (PLS family, Ridge, ...), also after
     * fromN4me(). Throws the native UNSUPPORTED refusal otherwise.
     */
    affineCoefficients(): AffineCoefficients;
    /** W, R, P, Q, x mean / scale of a fitted latent-variable model; native refusal otherwise. */
    latentStructure(): LatentStructure;
    /**
     * Importance profile (nFeaturesIn values) on rows X given in this
     * estimator's input space (normally the preprocessed training rows):
     * VIP, target-projection selectivity ratio or standardized coefficients
     * (ddof = 1), computed natively.
     */
    modelImportance(X: Matrix, options: ModelImportanceOptions): Float64Array;
    private dim;
    /** Releases the native estimator. */
    dispose(): void;
    protected predictMatrix(X: Matrix): Matrix;
    protected transformMatrix(X: Matrix): Matrix;
    protected inverseTransformMatrix(X: Matrix): Matrix;
    protected decisionMatrix(X: Matrix): Matrix;
    protected probaMatrix(X: Matrix): Matrix;
    protected labelArray(X: Matrix): number[];
    protected maskArray(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>): boolean[];
    protected classArray(): number[];
    protected selectedIndexArray(): number[];
    /** Reads a (handle, out, capacity, out_count) integer list. */
    private indexArray;
    private matrixOp;
    explainLinear(X: Matrix, background: Matrix, grouping?: FeatureGrouping): AttributionResult;
    private handle;
    private static methodIdOf;
}
/** predict(X) = X . coefficients + intercept (ABI 2.24). */
export interface AffineCoefficients {
    /** nFeaturesIn x nOutputs, row-major. */
    coefficients: Matrix;
    /** nOutputs. */
    intercept: Float64Array;
}
/** Latent structure of a fitted PLS-family model (ABI 2.24), row-major. */
export interface LatentStructure {
    nComponents: number;
    /** p x A (W). */
    xWeights: Matrix;
    /** p x A (R = W (P'W)^-1; scores T = ((X - xMean) / xScale) R). */
    xRotations: Matrix;
    /** p x A (P). */
    xLoadings: Matrix;
    /** q x A (Q, in the fitted Y units). */
    yLoadings: Matrix;
    /** p, centring used at fit (0 when uncentred). */
    xMean: Float64Array;
    /** p, scaling used at fit (1 when unscaled). */
    xScale: Float64Array;
}
/** Native n4m_importance_kind_t codes. */
export type ModelImportanceKind = "vip" | "selectivity_ratio" | "standardized_coefficients";
export interface ModelImportanceOptions {
    kind: ModelImportanceKind;
    /** Output column (selectivity ratio, standardized coefficients); default 0. VIP uses every output. */
    outputIndex?: number;
}
/** Splitter role: Data[n, p] (+ Target, groups) -> folds of 0-based row indices. */
export interface Splitter {
    split(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, groups?: number[]): Fold[];
}
/** Augmenter role: Data[n, p] -> augmented Data[n, p], train only. */
export interface Augmenter {
    augment(X: Matrix, axis?: Float64Array | number[]): Matrix;
}
/** Augmenter that mixes rows (mixup): the targets are mixed with the same draw, row for row. */
export interface TargetMixingAugmenter {
    augment(X: Matrix, y: Matrix | Float64Array | ArrayLike<number>, axis?: Float64Array | number[]): TargetMixingResult;
}
export interface TargetMixingResult {
    X: Matrix;
    Y: Matrix;
    /** Present with return_lineage. Row i is the primary row, with the recorded weight. */
    lineage?: {
        partnerIndices: number[];
        primaryWeights: Float64Array;
    };
}
/** Generic procedure (diagnostics, utilities): inputs -> named outputs. */
export interface Procedure {
    run(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
}
export interface Fold {
    train: number[];
    test: number[];
}
/**
 * A named output: a matrix, an integer vector, strings or a scalar. Integer
 * vectors are JS numbers (an int64 beyond 2^53 rounds) and the native kind is
 * not kept; NativeProcedure.runTyped() keeps both.
 */
export type ProcedureOutput = Matrix | number[] | string[] | number;
/** Base of the generated procedures: one native run, no fitted state. */
export declare abstract class NativeProcedure extends NativeMethod {
    protected runRaw<T>(X: Matrix, y: Matrix | Float64Array | ArrayLike<number> | undefined, inputs: FitInputs, read: (result: number) => T): T;
    protected splitFolds(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, groups?: number[]): Fold[];
    protected augmentMatrix(X: Matrix, axis?: Float64Array | number[]): Matrix;
    protected augmentWithTargets(X: Matrix, y: Matrix | Float64Array | ArrayLike<number>, axis?: Float64Array | number[]): TargetMixingResult;
    protected runOutputs(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): Record<string, ProcedureOutput>;
    /**
     * Run once and return every native output in native order with its native
     * kind (see TypedResultEntry): binary64 matrices with their native shape,
     * a scalar distinct from a 1x1 matrix, int32 vectors as Int32Array, int64
     * vectors as exact BigInt64Array, strings as UTF-8. Inputs, parameters and
     * refusals are those of run(); the untyped outputs of run() are unchanged.
     */
    runTyped(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number>, inputs?: FitInputs): ProcedureResult;
}
/** Every output of one procedure run, in native order (NativeProcedure.runTyped). */
export type ProcedureResult = TypedResultEntry[];
export {};
