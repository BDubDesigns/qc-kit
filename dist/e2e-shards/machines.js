#!/usr/bin/env node
/**
 * Works out how many e2e machines this CI run needs from the timings (plan.ts planMachines), and
 * writes them as a matrix for GitHub Actions. Run by actions/plan-machines (or by hand):
 *
 *   qc-plan-machines <timings, may be missing> [--target-minutes 4] [--max 8] [--min 1]
 *     [--overhead-seconds 0] [--fallback <max>]
 *
 * Prints the plan; with GITHUB_OUTPUT set, writes `count` (e.g. 3) and `matrix` (e.g. [1,2,3]).
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { parseTimings, planMachines } from "./plan.js";
const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
        'target-minutes': { type: 'string', default: '4' },
        max: { type: 'string', default: '8' },
        min: { type: 'string', default: '1' },
        'overhead-seconds': { type: 'string', default: '0' },
        fallback: { type: 'string' },
    },
});
const [file] = positionals;
if (!file)
    throw new Error('Usage: qc-plan-machines <timings file> [options]');
/** A number option, which must be one (a typo in CI should fail loudly, not plan 0 machines). */
function number(name, text) {
    const value = Number(text);
    if (text === undefined || text.trim() === '' || !Number.isFinite(value) || value < 0)
        throw new Error(`--${name} must be a number, not "${text ?? ''}"`);
    return value;
}
const max = number('max', values.max);
const timings = existsSync(file) ? parseTimings(readFileSync(file, 'utf8')) : null;
const { machines, load, reason } = planMachines(timings?.tests ?? null, {
    targetMs: number('target-minutes', values['target-minutes']) * 60_000,
    max,
    min: number('min', values.min),
    overheadMs: number('overhead-seconds', values['overhead-seconds']) * 1000,
    fallback: values.fallback === undefined || values.fallback === ''
        ? max
        : number('fallback', values.fallback),
});
const matrix = JSON.stringify(Array.from({ length: machines }, (_, i) => i + 1));
const seconds = load.map((ms) => Math.round(ms / 1000)).join(' ');
console.log(`Machines: ${machines} (${reason}).` +
    (seconds ? ` Planned seconds per machine: ${seconds}.` : ' Playwright splits by count.'));
if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `count=${machines}\nmatrix=${matrix}\n`);
}
