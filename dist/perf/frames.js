/** The value `share` of the way up `sorted` (ascending), by linear interpolation. */
export function percentile(sorted, share) {
    if (sorted.length === 0)
        return 0;
    const at = Math.min(Math.max(share, 0), 1) * (sorted.length - 1);
    const low = Math.floor(at);
    const high = Math.ceil(at);
    const lowValue = sorted[low] ?? 0;
    const highValue = sorted[high] ?? lowValue;
    return lowValue + (highValue - lowValue) * (at - low);
}
const round1 = (value) => Math.round(value * 10) / 10;
/** What a run of frame times (ms) comes to. Frames of 0 ms or less are left out. */
export function frameStats(frameMs, slowMs = 33) {
    const sorted = frameMs.filter((ms) => ms > 0).sort((a, b) => a - b);
    if (sorted.length === 0) {
        return {
            frames: 0,
            seconds: 0,
            averageFps: 0,
            medianFps: 0,
            low1Fps: 0,
            slowFrames: 0,
            worstMs: 0,
        };
    }
    const slowest = sorted.slice(sorted.length - Math.max(1, Math.round(sorted.length / 100)));
    const slowAverage = slowest.reduce((sum, ms) => sum + ms, 0) / slowest.length;
    const total = sorted.reduce((sum, ms) => sum + ms, 0);
    return {
        frames: sorted.length,
        seconds: round1(total / 1000),
        averageFps: round1((sorted.length * 1000) / total),
        medianFps: round1(1000 / percentile(sorted, 0.5)),
        low1Fps: round1(1000 / slowAverage),
        slowFrames: sorted.filter((ms) => ms > slowMs).length,
        worstMs: round1(sorted[sorted.length - 1] ?? 0),
    };
}
/** The median, 95th percentile and most of some timings (ms), to two places. */
export function timingStats(ms) {
    const sorted = [...ms].sort((a, b) => a - b);
    const round2 = (value) => Math.round(value * 100) / 100;
    return {
        median: round2(percentile(sorted, 0.5)),
        p95: round2(percentile(sorted, 0.95)),
        max: round2(sorted[sorted.length - 1] ?? 0),
    };
}
/**
 * Feed it every frame (`frame(ms, screen, pixelRatio)`); it logs a `perf.frames` event (the type
 * can be changed) for each stretch of frames on one screen at one pixel ratio, cut at most every
 * `sampleS`, and returns the sample when it logs one. `context` is added to every sample (a perf
 * tour's pass, say). Call `flush()` before sending, so the stretch in progress is logged too.
 */
export class FrameRecorder {
    #log;
    #rules;
    #type;
    #frames = [];
    #ms = 0;
    #screen = '';
    #pixelRatio = 0;
    #context = {};
    constructor(log, rules, type = 'perf.frames') {
        this.#log = log;
        this.#rules = rules;
        this.#type = type;
    }
    /** Added to every sample from now on (the samples so far are logged first, without it). */
    set context(context) {
        this.flush();
        this.#context = { ...context };
    }
    get context() {
        return { ...this.#context };
    }
    /** One frame drawn: how long it took (ms), on which screen, at what pixel ratio. */
    frame(ms, screen, pixelRatio) {
        let logged;
        if (screen !== this.#screen || pixelRatio !== this.#pixelRatio) {
            logged = this.flush();
            this.#screen = screen;
            this.#pixelRatio = pixelRatio;
        }
        if (ms > 0 && ms <= this.#rules.pauseMs) {
            this.#frames.push(ms);
            this.#ms += ms;
        }
        if (this.#ms >= this.#rules.sampleS * 1000)
            logged = this.flush() ?? logged;
        return logged;
    }
    /** Logs the stretch in progress (if it's long enough) and starts a new one. */
    flush() {
        const frames = this.#frames;
        const long = this.#ms >= this.#rules.minS * 1000;
        this.#frames = [];
        this.#ms = 0;
        if (!long || frames.length === 0)
            return undefined;
        const sample = {
            ...this.#context,
            screen: this.#screen,
            pixelRatio: Math.round(this.#pixelRatio * 100) / 100,
            ...frameStats(frames, this.#rules.slowMs),
        };
        this.#log.log(this.#type, sample);
        return sample;
    }
}
/** Samples grouped by `keyOf` (screen, or pass and screen), each group combined, in first-seen order. */
export function combineSamples(samples, keyOf) {
    const groups = new Map();
    for (const sample of samples) {
        const key = keyOf(sample);
        const was = groups.get(key);
        const frames = (was?.frames ?? 0) + sample.frames;
        const seconds = (was?.seconds ?? 0) + sample.seconds;
        groups.set(key, {
            frames,
            seconds: round1(seconds),
            averageFps: seconds > 0 ? round1(frames / seconds) : 0,
            low1Fps: Math.min(was?.low1Fps ?? Infinity, sample.low1Fps),
            slowFrames: (was?.slowFrames ?? 0) + sample.slowFrames,
            worstMs: Math.max(was?.worstMs ?? 0, sample.worstMs),
        });
    }
    return groups;
}
