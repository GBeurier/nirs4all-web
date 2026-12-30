// SPDX-License-Identifier: CECILL-2.1 OR AGPL-3.0-or-later
//
// The choice of the preprocessing for a second instrument (n4m_transfer_choice_* of
// n4m/domain_adaptation.h). The native session holds the search and the score. The caller applies
// the steps, which can be any transformation.
import { Context } from "./context.js";
import { Arena, checkIntegers, checkMatrix, readI64, seedValue } from "./explain.js";
import { checkStatus, getModule, makeMatrixView } from "./ffi.js";
import { MethodResult } from "./methodResult.js";
import { N4mError, Status } from "./types.js";
// n4m_transfer_choice_options_v1_t: uint64 struct_size @0, then 8 bytes for each field.
const INTEGERS = { nComponents: 8, depth: 16, keep: 24 };
const SEED = 32;
const WEIGHTS = { centroidWeight: 40, covarianceWeight: 48, spreadWeight: 56, evrWeight: 64 };
const OPTIONS_SIZE = 72;
function writeOptions(arena, options) {
    const m = getModule();
    const ptr = arena.alloc(OPTIONS_SIZE);
    checkStatus(m.ccall("n4m_transfer_choice_options_init_v1", "number", ["number"], [ptr]));
    const view = new DataView(m.HEAPU8.buffer);
    for (const [name, value] of Object.entries(options)) {
        if (value === undefined)
            continue;
        if (name === "seed") {
            view.setBigUint64(ptr + SEED, seedValue(value), true);
        }
        else if (name in INTEGERS) {
            checkIntegers(name, [value], 1);
            view.setBigInt64(ptr + INTEGERS[name], BigInt(value), true);
        }
        else if (name in WEIGHTS) {
            view.setFloat64(ptr + WEIGHTS[name], value, true);
        }
        else {
            throw new Error(`unknown transfer choice option ${name}`);
        }
    }
    return ptr;
}
/** Calls `use` with the views of the two matrices. */
function withViews(source, target, use) {
    checkMatrix("source", source);
    checkMatrix("target", target);
    const first = makeMatrixView(source.data, source.rows, source.cols);
    try {
        const second = makeMatrixView(target.data, target.rows, target.cols);
        try {
            return use(first.viewPtr, second.viewPtr);
        }
        finally {
            second.free();
        }
    }
    finally {
        first.free();
    }
}
function readResult(ctx, call) {
    const arena = new Arena();
    let result = null;
    try {
        const out = arena.alloc(4);
        checkStatus(call(out), ctx.handle);
        result = new MethodResult(getModule().getValue(out, "i32"));
        return new Map(result.entries().map(entry => [entry.name, entry.value]));
    }
    finally {
        result?.destroy();
        arena.free();
    }
}
/** The 18 default candidates, one estimator each. */
export function transferChoiceDefaultCandidates() {
    const ctx = Context.create();
    try {
        const result = readResult(ctx, out => getModule().ccall("n4m_transfer_choice_default_candidates_v1", "number", ["number", "number"], [ctx.handle, out]));
        return result.get("candidates").map(text => JSON.parse(text));
    }
    finally {
        ctx.destroy();
    }
}
/**
 * The native search. Until next() gives null, apply the chain that it gives, fitted on the source
 * rows, and submit the spectra of both instruments, or leaveOut() when a step fails.
 */
export class TransferChoiceSession {
    ctx;
    handle = 0;
    /** A candidate is a list of steps, each a number >= 0 of the caller: equal numbers are the same step. */
    constructor(source, target, candidates, options = {}) {
        const steps = [], offsets = [0];
        for (const candidate of candidates) {
            checkIntegers("candidates", candidate, candidate.length);
            for (let i = 0; i < candidate.length; i += 1)
                steps.push(candidate[i]);
            offsets.push(steps.length);
        }
        const m = getModule();
        const arena = new Arena();
        this.ctx = Context.create();
        try {
            withViews(source, target, (a, b) => {
                const out = arena.alloc(4);
                checkStatus(m.ccall("n4m_transfer_choice_create_v1", "number", ["number", "number", "number", "number", "number", "i64", "number", "number"], [this.ctx.handle, a, b, arena.int64(steps), arena.int64(offsets), BigInt(candidates.length),
                    writeOptions(arena, options), out]), this.ctx.handle);
                this.handle = m.getValue(out, "i32");
            });
        }
        catch (error) {
            this.ctx.destroy();
            throw error;
        }
        finally {
            arena.free();
        }
    }
    get native() {
        if (this.handle === 0)
            throw new Error("the transfer choice session was destroyed");
        return this.handle;
    }
    /** The chain to apply and its round, 1 for the candidates. null when the search is complete. */
    next() {
        const m = getModule();
        const arena = new Arena();
        try {
            const steps = arena.alloc(4), count = arena.alloc(8), round = arena.alloc(8);
            checkStatus(m.ccall("n4m_transfer_choice_next_v1", "number", ["number", "number", "number", "number", "number"], [this.ctx.handle, this.native, steps, count, round]), this.ctx.handle);
            const size = readI64(count);
            if (size === 0)
                return null;
            const view = new BigInt64Array(m.HEAPU8.buffer, m.getValue(steps, "i32") >>> 0, size);
            return { steps: Array.from(view, Number), round: readI64(round) };
        }
        finally {
            arena.free();
        }
    }
    /** The spectra of the two instruments after the chain. An N4mError with the status
     *  ERR_NUMERICAL_FAILURE says that the chain has no score: it is left out and the search goes on. */
    submit(source, target) {
        withViews(source, target, (a, b) => checkStatus(getModule().ccall("n4m_transfer_choice_submit_v1", "number", ["number", "number", "number", "number"], [this.ctx.handle, this.native, a, b]), this.ctx.handle));
    }
    /** Goes on without the chain. */
    leaveOut() {
        checkStatus(getModule().ccall("n4m_transfer_choice_leave_out_v1", "number", ["number", "number"], [this.ctx.handle, this.native]), this.ctx.handle);
    }
    result() {
        const entries = readResult(this.ctx, out => getModule().ccall("n4m_transfer_choice_result_v1", "number", ["number", "number", "number"], [this.ctx.handle, this.native, out]));
        const names = entries.get("measure_names");
        const measures = (table, row) => Object.fromEntries(names.map((name, column) => [name, table.data[row * table.cols + column]]));
        const steps = entries.get("chain_steps");
        const offsets = Array.from(entries.get("chain_offsets"), Number);
        const table = entries.get("measures");
        return {
            chains: Array.from(entries.get("scores").data, (score, row) => ({
                steps: Array.from(steps.subarray(offsets[row], offsets[row + 1]), Number),
                score, measures: measures(table, row),
            })),
            rawMeasures: measures(entries.get("raw_measures"), 0),
        };
    }
    /** Free the native session. Safe to call several times. */
    destroy() {
        if (this.handle === 0)
            return;
        getModule().ccall("n4m_transfer_choice_destroy", null, ["number"], [this.handle]);
        this.handle = 0;
        this.ctx.destroy();
    }
}
/**
 * Rank the chains of steps that bring the rows of `target`, from a second instrument, close to those
 * of `source`. `apply` fits the steps of a chain on the source rows and returns both sides after them.
 * Its error leaves the chain out. `leftOut` has the candidates that failed, with the reason: a longer
 * chain that fails is not there.
 */
export function transferChoice(input) {
    const session = new TransferChoiceSession(input.source, input.target, input.candidates, input.options);
    const leftOut = [];
    try {
        for (let chain = session.next(); chain !== null; chain = session.next()) {
            let reason = null;
            let made = null;
            try {
                made = input.apply(chain.steps);
            }
            catch (error) {
                reason = error instanceof Error ? error.message : String(error);
                session.leaveOut();
            }
            if (made !== null) {
                try {
                    session.submit(made.source, made.target);
                }
                catch (error) {
                    if (!(error instanceof N4mError) || error.status !== Status.ERR_NUMERICAL_FAILURE)
                        throw error;
                    reason = error.message;
                }
            }
            if (reason !== null && chain.round === 1)
                leftOut.push({ steps: chain.steps, reason });
        }
        return { ...session.result(), leftOut };
    }
    finally {
        session.destroy();
    }
}
