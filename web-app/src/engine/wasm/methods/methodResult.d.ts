import { Matrix } from "./types.js";
/** Copy a string result from a borrowed handle and a UTF-8 encoded key. */
export declare function readResultStrings(result: number, key: number, scratch: number): string[];
/** Native kind of a result entry, named after n4m_method_result_entry_kind_t. */
export type MethodResultKind = "double_matrix" | "int_vector" | "int64_vector" | "scalar" | "string_vector";
/**
 * One named result entry with its native kind. Every value is a JS-owned copy:
 * a row-major binary64 matrix with the native rows and columns (zero extents
 * included), one binary64 scalar (distinct from a 1x1 matrix), int32 values, exact
 * signed int64 values as BigInt, or UTF-8 strings.
 */
export type TypedResultEntry = {
    readonly name: string;
    readonly kind: "double_matrix";
    readonly value: Matrix;
} | {
    readonly name: string;
    readonly kind: "int_vector";
    readonly value: Int32Array;
} | {
    readonly name: string;
    readonly kind: "int64_vector";
    readonly value: BigInt64Array;
} | {
    readonly name: string;
    readonly kind: "scalar";
    readonly value: number;
} | {
    readonly name: string;
    readonly kind: "string_vector";
    readonly value: string[];
};
/** Copy one entry of a borrowed result; `kind` is its n4m_method_result_entry_kind_t. */
export declare function readTypedEntry(result: number, name: string, kind: number): TypedResultEntry;
/**
 * Every entry of a borrowed n4m_method_result_t, in native enumeration order
 * (n4m_method_result_entry), each with its native kind. The caller keeps
 * ownership of `result`.
 */
export declare function readTypedEntries(result: number): TypedResultEntry[];
export declare class MethodResult {
    private _ptr;
    constructor(ptr: number);
    /** Generic runner for the `(ctx, cfg, X[, Y, ...views], ...scalar-extras)
     *  -> n4m_method_result_t**` family — the bulk of the ~150 method_result
     *  producers. Matrix views are built BigInt-safe via makeMatrixView, so
     *  the deep entrypoints get correct dimensions under WASM_BIGINT=1.
     *  Returns an owning MethodResult; read outputs with matrix()/vector().
     *
     *  `extra` are the positional scalar args after the views, matching the C
     *  signature: "int" -> int32_t, "double" -> double, "int64" -> int64_t.
     *  (Methods taking raw caller buffers — e.g. weighted_pls sample_weights —
     *  need a thin per-method wrapper that mallocs the buffer; not handled
     *  here.) */
    static run(symbol: string, ctxHandle: number, cfgHandle: number, views: Matrix[], extra?: ReadonlyArray<{
        kind: "int" | "double" | "int64";
        value: number;
    }>): MethodResult;
    get handle(): number;
    /** Every entry in native order with its native kind (see TypedResultEntry). */
    entries(): TypedResultEntry[];
    /** Read a named double matrix by name. Returns a copy in JS-owned memory. */
    matrix(name: string): Matrix;
    /** Read a named int32 vector. */
    vectorInt(name: string): Int32Array;
    /** Read a named int64 vector without narrowing its elements to JS numbers. */
    vectorInt64(name: string): BigInt64Array;
    /** Read a named UTF-8 vector as JS-owned strings. */
    vectorString(name: string): string[];
    /** Read a named scalar (returns NaN if not present). */
    scalar(name: string): number;
    destroy(): void;
}
