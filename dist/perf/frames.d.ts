/**
 * Frame rates: what a run of frame times comes to, and a recorder a game feeds every frame that
 * logs a summary per screen. Pure (no DOM, no three.js). Frame times are milliseconds, one per
 * frame drawn. From Empty Your Warchest's stress test (Nov 2026).
 */
import type { Log } from '../logs/logger.ts';
/** The value `share` of the way up `sorted` (ascending), by linear interpolation. */
export declare function percentile(sorted: readonly number[], share: number): number;
export interface FrameStats {
    frames: number;
    /** Seconds the frames took, together. */
    seconds: number;
    /** The average rate (frames / seconds): what "60 fps" means. */
    averageFps: number;
    /** The median frame's rate. */
    medianFps: number;
    /** The "1% low": the average rate over the slowest 1% of frames (at least one). */
    low1Fps: number;
    /** Frames longer than `slowMs` (33 ms by default: under 30 fps, a visible hitch). */
    slowFrames: number;
    /** The longest frame (ms). */
    worstMs: number;
}
/** What a run of frame times (ms) comes to. Frames of 0 ms or less are left out. */
export declare function frameStats(frameMs: readonly number[], slowMs?: number): FrameStats;
/** The median, 95th percentile and most of some timings (ms), to two places. */
export declare function timingStats(ms: readonly number[]): {
    median: number;
    p95: number;
    max: number;
};
/** How the recorder cuts frames into samples. A game keeps these in its data. */
export interface RecorderRules {
    /** The longest sample (s of frames on one screen) before it's logged and a new one starts. */
    sampleS: number;
    /** Samples shorter than this (s) aren't logged: a screen passed through in a blink. */
    minS: number;
    /** A frame longer than this (ms) counts as slow. 33 ms: under 30 fps. */
    slowMs: number;
    /**
     * A frame longer than this (ms) isn't counted at all: the page was in the background, or the
     * phone asleep, not a hitch. Something like 1000.
     */
    pauseMs: number;
}
/** One logged sample: a screen's frames at one pixel ratio, and anything the game added. */
export type FrameSample = FrameStats & {
    screen: string;
    pixelRatio: number;
} & Record<string, unknown>;
/**
 * Feed it every frame (`frame(ms, screen, pixelRatio)`); it logs a `perf.frames` event (the type
 * can be changed) for each stretch of frames on one screen at one pixel ratio, cut at most every
 * `sampleS`, and returns the sample when it logs one. `context` is added to every sample (a perf
 * tour's pass, say). Call `flush()` before sending, so the stretch in progress is logged too.
 */
export declare class FrameRecorder {
    #private;
    constructor(log: Log, rules: RecorderRules, type?: string);
    /** Added to every sample from now on (the samples so far are logged first, without it). */
    set context(context: Record<string, unknown>);
    get context(): Record<string, unknown>;
    /** One frame drawn: how long it took (ms), on which screen, at what pixel ratio. */
    frame(ms: number, screen: string, pixelRatio: number): FrameSample | undefined;
    /** Logs the stretch in progress (if it's long enough) and starts a new one. */
    flush(): FrameSample | undefined;
}
/** Several samples of one screen as one: frames and slow frames added, the worst kept. */
export interface CombinedStats {
    frames: number;
    seconds: number;
    averageFps: number;
    /** The lowest of the samples' 1% lows. */
    low1Fps: number;
    slowFrames: number;
    worstMs: number;
}
/** Samples grouped by `keyOf` (screen, or pass and screen), each group combined, in first-seen order. */
export declare function combineSamples<S extends FrameStats>(samples: readonly S[], keyOf: (sample: S) => string): Map<string, CombinedStats>;
