import { Algorithm, Deflation, Solver } from "./types.js";
/** Settings made on `config`, by native setter; empty for anything else. Used by
 *  Model.fit, not exported by the package. */
export declare function configSettings(config: unknown): ReadonlyMap<string, number>;
/** RAII wrapper around n4m_config_t. */
export declare class Config {
    private _ptr;
    private constructor();
    private recordSetting;
    static create(): Config;
    get handle(): number;
    destroy(): void;
    setNComponents(k: number): void;
    setAlgorithm(a: Algorithm): void;
    setSolver(solver: Solver): void;
    setDeflation(d: Deflation): void;
    setCenterX(on: boolean): void;
    setCenterY(on: boolean): void;
    setStoreScores(on: boolean): void;
}
