import { type AttributionResult, type FeatureGrouping } from "./explain.js";
import { type AffineCoefficients, type FitInputs, type ParamValue } from "./estimatorRoles.js";
import type { Matrix } from "./types.js";
/**
 * A recipe step: a method id ("models.pls.cppls" or "n4m:models.pls.cppls"),
 * [methodId, params], {methodId, params} or a v8 recipe token
 * {class: "n4m:<id>", params}.
 */
export type RoleStep = string | [string, Record<string, ParamValue>] | {
    methodId: string;
    params?: Record<string, ParamValue>;
} | {
    class: string;
    params?: Record<string, ParamValue>;
};
/** Row inputs of new rows for transform (ABI 2.28). */
export interface TransformInputs {
    externalParameter?: Float64Array | number[];
}
/** Role a step plays in the pipeline. */
export type PipelineRole = "transformer" | "regressor" | "classifier" | "selector" | "sample_filter";
export interface RolePipelineStepInfo {
    methodId: string;
    role: PipelineRole;
    /** Index among the stateful steps; -1 for a sample filter (train-only). */
    stateIndex: number;
    /** The fitted state embeds training rows (export needs the opt-in). */
    containsTrainingRows: boolean;
    nFeaturesIn: number;
    nFeaturesOut: number;
    /** ABI 2.24: exact-affine at predict time (affine transform, affine terminal model, sample filter). */
    affine: boolean;
    /** ABI 2.24: output column j is the spectral position of input column j (transformers; same fitted width). */
    columnAligned: boolean;
}
export interface RolePipelineState {
    methodId: string;
    n4me: Uint8Array;
    containsTrainingRows: boolean;
}
/** Class labels: integer ids, or strings / numbers mapped to ids in sorted order. */
export type ClassLabel = number | string;
/** Native trained recipe of role steps, portable as N4ME states. */
export declare class RolePipeline {
    readonly steps: ReadonlyArray<RoleStep>;
    private ptr;
    private names;
    private classNames;
    private constructor();
    /** An unfitted pipeline; the recipe is validated natively. */
    static fromSteps(steps: ReadonlyArray<RoleStep>): RolePipeline;
    /**
     * A fitted pipeline rebuilt from one N4ME state per stateful step. The
     * native import refuses states that contradict the recipe (count, method,
     * parameters, role, widths). classNames restores the label table of a
     * classifier trained on strings or non-integer numbers; it is refused
     * unless it is a non-empty list of unique strings or finite numbers with
     * an entry for every class id of the fitted state.
     */
    static fromStates(steps: ReadonlyArray<RoleStep>, states: ReadonlyArray<Uint8Array | RolePipelineState>, options?: {
        featureNames?: string[];
        classNames?: ClassLabel[];
    }): RolePipeline;
    /** Writes in `steps` the former defaults that states of release 1.10 hold for unset parameters. */
    private writeFormerDefaults;
    get fitted(): boolean;
    /** Input column names stored at fit or import (undefined: positional). */
    get featureNames(): string[] | undefined;
    /**
     * Fits every step natively. y holds responses for a final regressor (a
     * vector or a row-major matrix) or class labels for a final classifier;
     * featureNames are stored and checked at every later call. The other
     * inputs reach the steps whose manifest declares them; the native core
     * refuses those no step uses, and `draws` (ABI 2.29) reaching more than
     * one step. Returns this; on failure the previous fit is kept.
     */
    fit(X: Matrix, y?: Matrix | Float64Array | ArrayLike<number> | ArrayLike<ClassLabel>, inputs?: FitInputs & {
        featureNames?: string[];
    }): this;
    /**
     * Training keep mask of the last fit (ABI 2.27, n4m_role_pipeline_fit_keep_mask):
     * one entry per row given to fit, true when every sample filter kept it. A
     * pipeline restored with fromStates has none (refused).
     */
    fitKeepMask(rows: number): boolean[];
    /** Predictions of a final regressor. */
    predict(X: Matrix, featureNames?: string[]): Matrix;
    /**
     * Rows after the transformers and selectors (the final step's input). With
     * `inputs.externalParameter` (ABI 2.28, one finite value per row of X),
     * regression-mode EPO applies the same fitted projection.
     */
    transform(X: Matrix, featureNames?: string[], inputs?: TransformInputs): Matrix;
    /** Class scores of a final classifier, one column per class in classes() order. */
    decisionFunction(X: Matrix, featureNames?: string[]): Matrix;
    /** Class probabilities, for final classifiers that define them. */
    predictProba(X: Matrix, featureNames?: string[]): Matrix;
    /** Class labels of a final classifier (names when trained on names). */
    predictLabels(X: Matrix, featureNames?: string[]): ClassLabel[];
    /**
     * Label table of a classifier fitted on names (index = class id), else
     * undefined. Unlike classes() it keeps labels whose rows a sample filter
     * removed, so an exported pipeline can restore every name.
     */
    labelNames(): ClassLabel[] | undefined;
    /** Fitted classes, ascending ids (names when trained on names). */
    classes(): ClassLabel[];
    /** Native class ids of the final classifier (n4m_role_pipeline_classes). */
    private static classIds;
    /** Per step: method, role played, state index, fitted widths, training rows, affine / column-aligned traits. */
    stepsInfo(): RolePipelineStepInfo[];
    /** One step of stepsInfo(). */
    stepInfo(step: number): RolePipelineStepInfo;
    /**
     * Exact raw-input affine map predict(X) = X B_raw + b_raw of a fitted
     * pipeline whose transformers / selectors are all affine and whose final
     * model is affine (B_raw = A' B composed natively). The native refusal
     * names the first non-affine step ("step <i> (<method id>): ...").
     */
    inputAffineCoefficients(): AffineCoefficients & {
        nFeaturesIn: number;
    };
    /**
     * One N4ME state per stateful step. A state that embeds training rows is
     * refused unless allowTrainingRows is set.
     */
    exportStates(options?: {
        allowTrainingRows?: boolean;
    }): RolePipelineState[];
    /**
     * The N4ME state of the stateful step `stateIndex` (see
     * RolePipelineStepInfo.stateIndex) alone, as exportStates() writes it;
     * the other states are not serialized. A state that embeds training rows
     * is refused unless allowTrainingRows is set.
     */
    exportState(stateIndex: number, options?: {
        allowTrainingRows?: boolean;
    }): RolePipelineState;
    private exportStep;
    /** Releases the native pipeline. */
    dispose(): void;
    private create;
    private publish;
    explainLinear(X: Matrix, background: Matrix, grouping?: FeatureGrouping): AttributionResult;
    private handle;
    private label;
    private static setFeatureNames;
    /** Native width and feature-name check of X (names optional: positional). */
    private checkFeatures;
    private static stepInfo;
    private matrixOp;
}
