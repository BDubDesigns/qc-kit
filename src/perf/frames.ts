/**
 * Frame rates: what a run of frame times comes to, and a recorder a game feeds every frame that
 * logs a summary per screen. Pure (no DOM, no three.js). Frame times are milliseconds, one per
 * frame drawn. From Empty Your Warchest's stress test (Nov 2026).
 */
import type { Log } from '../logs/logger.ts';

/** The value `share` of the way up `sorted` (ascending), by linear interpolation. */
export function percentile(sorted: readonly number[], share: number): number {
  if (sorted.length === 0) return 0;
  const at = Math.min(Math.max(share, 0), 1) * (sorted.length - 1);
  const low = Math.floor(at);
  const high = Math.ceil(at);
  const lowValue = sorted[low] ?? 0;
  const highValue = sorted[high] ?? lowValue;
  return lowValue + (highValue - lowValue) * (at - low);
}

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

const round1 = (value: number): number => Math.round(value * 10) / 10;

/** What a run of frame times (ms) comes to. Frames of 0 ms or less are left out. */
export function frameStats(frameMs: readonly number[], slowMs = 33): FrameStats {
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
export function timingStats(ms: readonly number[]): { median: number; p95: number; max: number } {
  const sorted = [...ms].sort((a, b) => a - b);
  const round2 = (value: number) => Math.round(value * 100) / 100;
  return {
    median: round2(percentile(sorted, 0.5)),
    p95: round2(percentile(sorted, 0.95)),
    max: round2(sorted[sorted.length - 1] ?? 0),
  };
}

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
export class FrameRecorder {
  readonly #log: Log;
  readonly #rules: RecorderRules;
  readonly #type: string;
  #frames: number[] = [];
  #ms = 0;
  #screen = '';
  #pixelRatio = 0;
  #context: Record<string, unknown> = {};

  constructor(log: Log, rules: RecorderRules, type = 'perf.frames') {
    this.#log = log;
    this.#rules = rules;
    this.#type = type;
  }

  /** Added to every sample from now on (the samples so far are logged first, without it). */
  set context(context: Record<string, unknown>) {
    this.flush();
    this.#context = { ...context };
  }

  get context(): Record<string, unknown> {
    return { ...this.#context };
  }

  /** One frame drawn: how long it took (ms), on which screen, at what pixel ratio. */
  frame(ms: number, screen: string, pixelRatio: number): FrameSample | undefined {
    let logged: FrameSample | undefined;
    if (screen !== this.#screen || pixelRatio !== this.#pixelRatio) {
      logged = this.flush();
      this.#screen = screen;
      this.#pixelRatio = pixelRatio;
    }
    if (ms > 0 && ms <= this.#rules.pauseMs) {
      this.#frames.push(ms);
      this.#ms += ms;
    }
    if (this.#ms >= this.#rules.sampleS * 1000) logged = this.flush() ?? logged;
    return logged;
  }

  /** Logs the stretch in progress (if it's long enough) and starts a new one. */
  flush(): FrameSample | undefined {
    const frames = this.#frames;
    const long = this.#ms >= this.#rules.minS * 1000;
    this.#frames = [];
    this.#ms = 0;
    if (!long || frames.length === 0) return undefined;
    const sample: FrameSample = {
      ...this.#context,
      screen: this.#screen,
      pixelRatio: Math.round(this.#pixelRatio * 100) / 100,
      ...frameStats(frames, this.#rules.slowMs),
    };
    this.#log.log(this.#type, sample);
    return sample;
  }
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
export function combineSamples<S extends FrameStats>(
  samples: readonly S[],
  keyOf: (sample: S) => string,
): Map<string, CombinedStats> {
  const groups = new Map<string, CombinedStats>();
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
