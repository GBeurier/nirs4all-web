import { type Matrix } from "./types.js";
export interface TransferChoiceOptions {
    /** Components of the measures (default 10). */
    nComponents?: number;
    /** Rounds of the search: the number of candidates in the longest chain (default 1). */
    depth?: number;
    /** Number of candidates that make longer chains (default 5). */
    keep?: number;
    /** uint64 (default 0): a bigint for the values above Number.MAX_SAFE_INTEGER. */
    seed?: number | bigint;
    /** Default 0.4. */
    centroidWeight?: number;
    /** Default 0.3. */
    covarianceWeight?: number;
    /** Default 0.2. */
    spreadWeight?: number;
    /** Default 0.1. */
    evrWeight?: number;
}
/** One estimator of the default candidates, with the parameters that differ from its defaults. */
export interface TransferCandidate {
    method_id: string;
    params: Record<string, number | string>;
}
export interface RankedChain {
    /** The steps, by the numbers of the caller. */
    steps: number[];
    score: number;
    /** By name. Only centroid_distance, covariance_similarity, spread_distance and evr_source make the score. */
    measures: Record<string, number>;
}
export interface TransferRanking {
    /** From the best to the worst. The chain without a step is always there. */
    chains: RankedChain[];
    /** Measures of the spectra without a step. */
    rawMeasures: Record<string, number>;
}
/** The 18 default candidates, one estimator each. */
export declare function transferChoiceDefaultCandidates(): TransferCandidate[];
/**
 * The native search. Until next() gives null, apply the chain that it gives, fitted on the source
 * rows, and submit the spectra of both instruments, or leaveOut() when a step fails.
 */
export declare class TransferChoiceSession {
    private readonly ctx;
    private handle;
    /** A candidate is a list of steps, each a number >= 0 of the caller: equal numbers are the same step. */
    constructor(source: Matrix, target: Matrix, candidates: ReadonlyArray<ArrayLike<number>>, options?: TransferChoiceOptions);
    private get native();
    /** The chain to apply and its round, 1 for the candidates. null when the search is complete. */
    next(): {
        steps: number[];
        round: number;
    } | null;
    /** The spectra of the two instruments after the chain. An N4mError with the status
     *  ERR_NUMERICAL_FAILURE says that the chain has no score: it is left out and the search goes on. */
    submit(source: Matrix, target: Matrix): void;
    /** Goes on without the chain. */
    leaveOut(): void;
    result(): TransferRanking;
    /** Free the native session. Safe to call several times. */
    destroy(): void;
}
/**
 * Rank the chains of steps that bring the rows of `target`, from a second instrument, close to those
 * of `source`. `apply` fits the steps of a chain on the source rows and returns both sides after them.
 * Its error leaves the chain out. `leftOut` has the candidates that failed, with the reason: a longer
 * chain that fails is not there.
 */
export declare function transferChoice(input: {
    source: Matrix;
    target: Matrix;
    candidates: ReadonlyArray<ArrayLike<number>>;
    options?: TransferChoiceOptions;
    apply: (steps: number[]) => {
        source: Matrix;
        target: Matrix;
    };
}): TransferRanking & {
    leftOut: {
        steps: number[];
        reason: string;
    }[];
};
