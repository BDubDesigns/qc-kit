/**
 * Splits the e2e tests across CI's machines by how long each one takes, so every machine finishes
 * at about the same time. Pure: no Playwright, no files, so it's unit tested
 * (tests/e2eShardsPlan.test.ts). The reporter beside it (reporter.ts) feeds it Playwright's tests,
 * and merge.ts keeps the timings up to date after each CI run.
 */
/** Each test's typical time in ms, by key (its project, file and titles), averaged over runs. */
export interface Timings {
    version: 1;
    /** When the timings were last updated (ISO). */
    updated: string;
    /** How many runs they've been averaged over. */
    runs: number;
    tests: Record<string, number>;
}
/** What one CI machine measured: every test key it saw, and the times of the ones that passed. */
export interface ShardTimes {
    tests: string[];
    times: Record<string, number>;
}
/** A unit of work that must stay on one machine: one test, or a serial group of them. */
export interface Unit {
    /** The keys of the tests in it. */
    keys: string[];
}
/**
 * How much a new run's time moves a test's average: the same test takes 0.7 to 1.6 times as long
 * between GitHub runs, so one run's times over-fit. 0.3 lets a real change show within a few runs.
 */
export declare const NEW_RUN_WEIGHT = 0.3;
/** Reads a timings file's contents, or null when it isn't one (then CI splits by count). */
export declare function parseTimings(text: string): Timings | null;
/** The median of the known times: the guess for a test with none yet (1 s if nothing is known). */
export declare function typicalTime(tests: Record<string, number>): number;
/**
 * Gives each unit to a machine: the slowest first, each to the machine with the least work so far
 * (longest processing time first, the textbook way to balance jobs across machines). Every
 * machine runs this on the same tests and timings, so they all reach the same split. Returns each
 * unit's machine (0-based), in the units' order, and each machine's planned ms.
 */
export declare function planShards(units: readonly Unit[], timings: Record<string, number>, total: number): {
    shardOf: number[];
    load: number[];
};
/**
 * The timings after a run: each test that passed moves its average toward its new time; a test
 * that didn't (failed, or its machine was cancelled) keeps its old one; a test no machine saw any
 * more (deleted or renamed) is dropped.
 */
export declare function mergeTimings(previous: Timings | null, shards: readonly ShardTimes[], now: Date, weight?: number): Timings;
