import type { HighLeverageFilterParams, SpectralQualityFilterParams } from "./estimatorRolesGenerated.js";
import type { Matrix } from "./types.js";
export type CompositeFilterSpec = ({
    kind: "leverage";
} & HighLeverageFilterParams) | ({
    kind: "quality";
} & SpectralQualityFilterParams);
export interface CompositeFilterResult {
    keep: boolean[];
    nSamples: number;
    nKept: number;
    nExcluded: number;
    exclusionRate: number;
}
/** A fitted composition of native outlier filters. Release it with dispose(). */
export declare class CompositeFilter {
    private readonly mode;
    private state?;
    private readonly filters;
    constructor(mode: "any" | "all", filters: readonly CompositeFilterSpec[]);
    /** Fit the leverage filters on calibration rows and replace the old state on success. */
    fit(train: Matrix): this;
    apply(input: Matrix): CompositeFilterResult;
    dispose(): void;
}
