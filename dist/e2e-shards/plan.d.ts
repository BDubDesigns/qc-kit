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
/** How `planMachines` sizes a run. */
export interface MachineRules {
    /** Each machine's planned test time should come in under this (ms). */
    targetMs: number;
    /** Never more machines than this: keep a run within about half the jobs GitHub runs at once. */
    max: number;
    /** Never fewer than this. */
    min: number;
    /** Time each machine spends inside the target but outside the measured tests (ms), e.g. a build. */
    overheadMs: number;
    /** Machines when there are no timings yet (a new repo, or timings expired). */
    fallback: number;
}
/**
 * How many CI machines a run needs: the fewest whose split (planShards, as each machine will plan
 * it) keeps every machine under the target, capped at `max`. It sees only the tests the timings
 * know (it runs before Playwright lists them), so a PR's new tests count from main's next run.
 * Returns the count and each machine's planned ms for it.
 */
export declare function planMachines(timings: Record<string, number> | null, rules: MachineRules): {
    machines: number;
    load: number[];
    reason: string;
};
