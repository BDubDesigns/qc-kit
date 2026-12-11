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
export const NEW_RUN_WEIGHT = 0.3;

/** Reads a timings file's contents, or null when it isn't one (then CI splits by count). */
export function parseTimings(text: string): Timings | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof raw !== 'object' || raw === null) return null;
  const { version, updated, runs, tests } = raw as Record<string, unknown>;
  if (version !== 1 || typeof updated !== 'string' || typeof runs !== 'number') return null;
  if (typeof tests !== 'object' || tests === null) return null;
  const times = Object.entries(tests);
  if (!times.every(([, ms]) => typeof ms === 'number' && Number.isFinite(ms) && ms >= 0))
    return null;
  return { version, updated, runs, tests: Object.fromEntries(times) };
}

/** The median of the known times: the guess for a test with none yet (1 s if nothing is known). */
export function typicalTime(tests: Record<string, number>): number {
  const times = Object.values(tests).sort((a, b) => a - b);
  if (times.length === 0) return 1000;
  const mid = Math.floor(times.length / 2);
  return times.length % 2 ? (times[mid] ?? 0) : ((times[mid - 1] ?? 0) + (times[mid] ?? 0)) / 2;
}

/**
 * Gives each unit to a machine: the slowest first, each to the machine with the least work so far
 * (longest processing time first, the textbook way to balance jobs across machines). Every
 * machine runs this on the same tests and timings, so they all reach the same split. Returns each
 * unit's machine (0-based), in the units' order, and each machine's planned ms.
 */
export function planShards(
  units: readonly Unit[],
  timings: Record<string, number>,
  total: number,
): { shardOf: number[]; load: number[] } {
  const guess = typicalTime(timings);
  const cost = units.map((unit) =>
    unit.keys.reduce((sum, key) => sum + (timings[key] ?? guess), 0),
  );
  // Ties break by the first key, so the order Playwright lists tests in can't change the split.
  const order = units
    .map((unit, index) => ({ index, cost: cost[index] ?? 0, key: unit.keys[0] ?? '' }))
    .sort((a, b) => b.cost - a.cost || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  const load = Array.from({ length: total }, () => 0);
  const shardOf = units.map(() => 0);
  for (const { index, cost: ms } of order) {
    let lightest = 0;
    for (let shard = 1; shard < total; shard++)
      if ((load[shard] ?? 0) < (load[lightest] ?? 0)) lightest = shard;
    shardOf[index] = lightest;
    load[lightest] = (load[lightest] ?? 0) + ms;
  }
  return { shardOf, load };
}

/**
 * The timings after a run: each test that passed moves its average toward its new time; a test
 * that didn't (failed, or its machine was cancelled) keeps its old one; a test no machine saw any
 * more (deleted or renamed) is dropped.
 */
export function mergeTimings(
  previous: Timings | null,
  shards: readonly ShardTimes[],
  now: Date,
  weight = NEW_RUN_WEIGHT,
): Timings {
  const seen = new Set(shards.flatMap((shard) => shard.tests));
  const measured = Object.assign({}, ...shards.map((shard) => shard.times)) as Record<
    string,
    number
  >;
  const tests: Record<string, number> = {};
  for (const key of [...seen].sort()) {
    const old = previous?.tests[key];
    const ms = measured[key];
    if (ms === undefined) {
      if (old !== undefined) tests[key] = old;
    } else tests[key] = Math.round(old === undefined ? ms : old + (ms - old) * weight);
  }
  return { version: 1, updated: now.toISOString(), runs: (previous?.runs ?? 0) + 1, tests };
}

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
export function planMachines(
  timings: Record<string, number> | null,
  rules: MachineRules,
): { machines: number; load: number[]; reason: string } {
  const max = Math.max(1, Math.floor(rules.max));
  const min = Math.min(max, Math.max(1, Math.floor(rules.min)));
  const keys = timings ? Object.keys(timings) : [];
  if (!timings || keys.length === 0) {
    const machines = Math.min(max, Math.max(min, Math.floor(rules.fallback)));
    return { machines, load: [], reason: 'no timings yet' };
  }
  const units = keys.map((key) => ({ keys: [key] }));
  // More machines than tests would sit idle.
  const most = Math.max(min, Math.min(max, keys.length));
  let plan = { machines: most, load: [] as number[] };
  for (let machines = min; machines <= most; machines++) {
    const { load } = planShards(units, timings, machines);
    plan = { machines, load };
    if (Math.max(...load) + rules.overheadMs <= rules.targetMs) {
      return { ...plan, reason: 'the fewest under the target' };
    }
  }
  const why = most < max ? `one test a machine (${keys.length} tests)` : `capped at ${max}`;
  return { ...plan, reason: `${why}: over the target` };
}
