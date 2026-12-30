// SPDX-License-Identifier: CECILL-2.1 OR AGPL-3.0-or-later
import { checkStatus, getModule } from "./ffi.js";
/** Settings that a caller made on each Config, by native setter. An explicit value
 *  can equal the native default, so the native object cannot tell them apart. */
const settingsMade = new WeakMap();
/** Settings made on `config`, by native setter; empty for anything else. Used by
 *  Model.fit, not exported by the package. */
export function configSettings(config) {
    return settingsMade.get(config) ?? new Map();
}
/** RAII wrapper around n4m_config_t. */
export class Config {
    _ptr;
    constructor(ptr) {
        this._ptr = ptr;
        settingsMade.set(this, new Map());
    }
    recordSetting(setter, value) {
        settingsMade.get(this)?.set(setter, value);
    }
    static create() {
        const m = getModule();
        const out = m._malloc(4);
        try {
            const status = m.ccall("n4m_config_create", "number", ["number"], [out]);
            checkStatus(status);
            return new Config(m.getValue(out, "i32"));
        }
        finally {
            m._free(out);
        }
    }
    get handle() {
        return this._ptr;
    }
    destroy() {
        if (this._ptr === 0)
            return;
        getModule().ccall("n4m_config_destroy", null, ["number"], [this._ptr]);
        this._ptr = 0;
    }
    setNComponents(k) {
        const s = getModule().ccall("n4m_config_set_n_components", "number", ["number", "number"], [this._ptr, k]);
        checkStatus(s);
        this.recordSetting("n4m_config_set_n_components", k);
    }
    setAlgorithm(a) {
        const s = getModule().ccall("n4m_config_set_algorithm", "number", ["number", "number"], [this._ptr, a]);
        checkStatus(s);
        this.recordSetting("n4m_config_set_algorithm", a);
    }
    setSolver(solver) {
        const s = getModule().ccall("n4m_config_set_solver", "number", ["number", "number"], [this._ptr, solver]);
        checkStatus(s);
        this.recordSetting("n4m_config_set_solver", solver);
    }
    setDeflation(d) {
        const s = getModule().ccall("n4m_config_set_deflation", "number", ["number", "number"], [this._ptr, d]);
        checkStatus(s);
        this.recordSetting("n4m_config_set_deflation", d);
    }
    setCenterX(on) {
        const s = getModule().ccall("n4m_config_set_center_x", "number", ["number", "number"], [this._ptr, on ? 1 : 0]);
        checkStatus(s);
        this.recordSetting("n4m_config_set_center_x", on ? 1 : 0);
    }
    setCenterY(on) {
        const s = getModule().ccall("n4m_config_set_center_y", "number", ["number", "number"], [this._ptr, on ? 1 : 0]);
        checkStatus(s);
        this.recordSetting("n4m_config_set_center_y", on ? 1 : 0);
    }
    setStoreScores(on) {
        const s = getModule().ccall("n4m_config_set_store_scores", "number", ["number", "number"], [this._ptr, on ? 1 : 0]);
        checkStatus(s);
        this.recordSetting("n4m_config_set_store_scores", on ? 1 : 0);
    }
}
