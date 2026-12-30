import "./estimatorRolesGenerated.js";
import { Matrix } from "./types.js";
/**
 * Portable `*_select` names of the historical selector C entry points. Each
 * fits its catalog selector role (legacySelectorsGenerated.ts, generated from
 * the catalog and the public header).
 */
export declare const selectorMethods: readonly string[];
/**
 * Fit the catalog selector role of a portable `*_select` name and return its
 * ranked zero-based selected columns. `methodParams` holds the entry point's
 * arguments; omitted ones take the role defaults, except those without a
 * published default (top-k), which are required; seeds default to 0.
 * `nComponents` sets the role's component count where the entry point took
 * one. Entry points with an internal-CV plan use min(3, rows / 2) folds.
 */
export declare function selectVariables(method: string, X: Matrix, Y: Matrix, nComponents?: number, methodParams?: Record<string, unknown>): BigInt64Array;
/** Native SPA (the authors' spa.m with the elimination of Galvao et al. 2008)
 * scored by leave-one-out cross-validation; mMax 0 selects min(N - 2, K). */
export declare function selectSpa(X: Matrix, Y: Matrix, mMin?: number, mMax?: number, autoscaling?: boolean, elimination?: boolean): BigInt64Array;
