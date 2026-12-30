/** Catalog selector role of a portable `*_select` name. */
export interface LegacySelectorSpec {
    /** Catalog selector method id. */
    readonly methodId: string;
    /** Entry-point argument -> role parameter, in header order. */
    readonly arguments: Readonly<Record<string, string>>;
    /** Choices of the enumerated role parameters (an integer code is a position). */
    readonly choices: Readonly<Record<string, readonly string[]>>;
    /** Arguments without a published default. */
    readonly required: readonly string[];
    /** The entry point took a component count (`nComponents`). */
    readonly components: boolean;
    /** An internal-CV plan sets the role's `cv`. */
    readonly plan: boolean;
}
export declare const LEGACY_SELECTORS: Readonly<Record<string, LegacySelectorSpec>>;
