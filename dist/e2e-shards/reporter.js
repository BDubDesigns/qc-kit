/**
 * A Playwright reporter that does CI's sharding by measured times instead of by count
 * (Playwright's `preprocess` hook, 1.65+). With `--shard=n/m` and a timings file in
 * `PW_TIMINGS`, every machine plans the same split (plan.ts) and runs only its own part; with no
 * file (or a bad one), Playwright splits by count as before. With `PW_TIMES_OUT`, it also writes
 * what this machine measured, for merge.ts to fold into the next timings file.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { parseTimings, planShards } from "./plan.js";
/** A test's key in the timings: its project, file and titles. */
export function testKey(test) {
    return test.titlePath().slice(1).join(' › ');
}
/**
 * The tests that must run together on one machine: the outermost suite under its project that
 * doesn't run its tests in parallel (`describe.serial`, or a file without `fullyParallel`), else
 * the test alone.
 */
function unitsOf(suite, testRun) {
    const groups = new Map();
    for (const test of suite.allTests()) {
        let owner = test;
        let parent = test.parent;
        while (parent && (parent.type === 'file' || parent.type === 'describe')) {
            if (testRun.mode(parent) !== 'parallel')
                owner = parent;
            parent = parent.parent;
        }
        groups.set(owner, [...(groups.get(owner) ?? []), test]);
    }
    return [...groups.values()];
}
export default class ShardReporter {
    timingsFile = process.env.PW_TIMINGS;
    timesOut = process.env.PW_TIMES_OUT;
    measured = { tests: [], times: {} };
    preprocess({ config, suite, testRun, }) {
        this.measured.tests = suite.allTests().map(testKey);
        const shard = config.shard;
        if (!shard || !this.timingsFile)
            return Promise.resolve();
        if (!existsSync(this.timingsFile)) {
            console.log(`Shards: no timings at ${this.timingsFile}, splitting by count.`);
            return Promise.resolve();
        }
        const timings = parseTimings(readFileSync(this.timingsFile, 'utf8'));
        if (!timings) {
            console.log(`Shards: ${this.timingsFile} isn't a timings file, splitting by count.`);
            return Promise.resolve();
        }
        testRun.skipSharding();
        const groups = unitsOf(suite, testRun);
        const units = groups.map((tests) => ({ keys: tests.map(testKey) }));
        const { shardOf, load } = planShards(units, timings.tests, shard.total);
        let mine = 0;
        groups.forEach((tests, index) => {
            if (shardOf[index] === shard.current - 1)
                mine += tests.length;
            else
                for (const test of tests)
                    testRun.exclude(test);
        });
        const seconds = load.map((ms) => Math.round(ms / 1000));
        console.log(`Shards: ${mine} tests on ${shard.current}/${shard.total}, balanced by the timings of ` +
            `${timings.updated} (${timings.runs} runs). Planned seconds per shard: ${seconds.join(' ')}`);
        return Promise.resolve();
    }
    onTestEnd(test, result) {
        // A retry's or a failure's time says little about the test's usual time.
        if (result.status === 'passed' && result.retry === 0)
            this.measured.times[testKey(test)] = result.duration;
    }
    onEnd() {
        if (!this.timesOut)
            return;
        mkdirSync(dirname(this.timesOut), { recursive: true });
        writeFileSync(this.timesOut, JSON.stringify(this.measured, null, 1));
    }
    printsToStdio() {
        return false;
    }
}
