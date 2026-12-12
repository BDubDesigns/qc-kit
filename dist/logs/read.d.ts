/** The newest key that ends in `-<code>` (keys start with their time, so they sort by it). */
export declare function keyForCode(keys: readonly string[], code: string): string | undefined;
/** The command: `qc-read-log <code> [file]`, its settings from the environment. */
export declare function main(): Promise<void>;
