import { describe, expect, it } from 'vitest';
import {
  combineSamples,
  FrameRecorder,
  frameStats,
  percentile,
  timingStats,
  type FrameSample,
  type RecorderRules,
} from '../src/perf/frames.ts';
import { TourClock, tourAt, tourSeconds, type TourPlan } from '../src/perf/tour.ts';

describe('frameStats', () => {
  it('works out the average, the 1% low and the slow frames', () => {
    // 99 frames at 60 fps and one 50 ms hitch.
    const frames = [...Array<number>(99).fill(1000 / 60), 50];
    const stats = frameStats(frames);
    expect(stats.frames).toBe(100);
    expect(stats.medianFps).toBe(60);
    expect(stats.low1Fps).toBe(20);
    expect(stats.slowFrames).toBe(1);
    expect(stats.worstMs).toBe(50);
    expect(stats.averageFps).toBeCloseTo(100 / (99 / 60 + 0.05), 0);
    expect(stats.seconds).toBe(1.7);
  });

  it('is all zeros for no frames, and leaves out frames of 0 ms', () => {
    expect(frameStats([0, -1]).frames).toBe(0);
    expect(frameStats([]).averageFps).toBe(0);
  });

  it('interpolates percentiles', () => {
    expect(percentile([10, 20], 0.5)).toBe(15);
    expect(percentile([], 0.5)).toBe(0);
    expect(timingStats([1, 2, 3, 4])).toEqual({ median: 2.5, p95: 3.85, max: 4 });
  });
});

const rules: RecorderRules = { sampleS: 2, minS: 0.5, slowMs: 33, pauseMs: 1000 };

const recorded = () => {
  const logged: { type: string; data: Readonly<Record<string, unknown>> | undefined }[] = [];
  const recorder = new FrameRecorder({ log: (type, data) => logged.push({ type, data }) }, rules);
  return { logged, recorder };
};

describe('FrameRecorder', () => {
  it('logs a sample when the screen changes, with its pixel ratio', () => {
    const { logged, recorder } = recorded();
    for (let i = 0; i < 60; i++) recorder.frame(16, 'ranch', 2);
    const sample = recorder.frame(16, 'barn', 2);
    expect(sample?.screen).toBe('ranch');
    expect(logged).toHaveLength(1);
    expect(logged[0]?.type).toBe('perf.frames');
    expect(logged[0]?.data).toMatchObject({ screen: 'ranch', pixelRatio: 2, frames: 60 });
  });

  it('cuts a long stay into samples of sampleS', () => {
    const { logged, recorder } = recorded();
    for (let i = 0; i < 300; i++) recorder.frame(20, 'ranch', 1.5);
    // 300 × 20 ms = 6 s: three 2 s samples.
    expect(logged).toHaveLength(3);
  });

  it('starts a new sample when the pixel ratio changes', () => {
    const { logged, recorder } = recorded();
    for (let i = 0; i < 50; i++) recorder.frame(20, 'ranch', 2);
    for (let i = 0; i < 50; i++) recorder.frame(20, 'ranch', 1.25);
    recorder.flush();
    expect(logged.map((event) => event.data?.['pixelRatio'])).toEqual([2, 1.25]);
  });

  it("doesn't log a screen passed through in a blink, or count a pause as a frame", () => {
    const { logged, recorder } = recorded();
    for (let i = 0; i < 5; i++) recorder.frame(16, 'door', 2);
    recorder.frame(5000, 'ranch', 2);
    for (let i = 0; i < 40; i++) recorder.frame(16, 'ranch', 2);
    recorder.flush();
    expect(logged).toHaveLength(1);
    expect(logged[0]?.data).toMatchObject({ screen: 'ranch', frames: 40, worstMs: 16 });
  });

  it('adds its context to every sample from then on', () => {
    const { logged, recorder } = recorded();
    for (let i = 0; i < 40; i++) recorder.frame(16, 'ranch', 2);
    recorder.context = { pass: 'capped' };
    for (let i = 0; i < 40; i++) recorder.frame(16, 'ranch', 2);
    recorder.flush();
    expect(logged.map((event) => event.data?.['pass'])).toEqual([undefined, 'capped']);
  });
});

describe('combineSamples', () => {
  it('adds frames up per key and keeps the worst', () => {
    const sample = (screen: string, frames: number, seconds: number, worstMs: number) =>
      ({
        screen,
        pixelRatio: 2,
        frames,
        seconds,
        averageFps: frames / seconds,
        medianFps: 60,
        low1Fps: 1000 / worstMs,
        slowFrames: worstMs > 33 ? 1 : 0,
        worstMs,
      }) satisfies FrameSample;
    const combined = combineSamples(
      [sample('ranch', 120, 2, 20), sample('barn', 60, 2, 40), sample('ranch', 60, 2, 50)],
      (s) => s.screen,
    );
    expect([...combined.keys()]).toEqual(['ranch', 'barn']);
    expect(combined.get('ranch')).toEqual({
      frames: 180,
      seconds: 4,
      averageFps: 45,
      low1Fps: 20,
      slowFrames: 1,
      worstMs: 50,
    });
  });
});

describe('the perf tour', () => {
  const plan: TourPlan = {
    steps: [
      { id: 'ranch', seconds: 10 },
      { id: 'barn', seconds: 5 },
    ],
    passes: [
      { id: 'full', pixelRatioCap: null },
      { id: 'capped', pixelRatioCap: 1 },
    ],
  };

  it('takes every step on every pass', () => {
    expect(tourSeconds(plan)).toBe(30);
    expect(tourAt(plan, 0)).toMatchObject({ step: { id: 'ranch' }, pass: { id: 'full' } });
    expect(tourAt(plan, 12)).toMatchObject({ step: { id: 'barn' }, intoS: 2 });
    expect(tourAt(plan, 15)).toMatchObject({ step: { id: 'ranch' }, pass: { id: 'capped' } });
    expect(tourAt(plan, 30)).toEqual({ done: true });
  });

  it('says once when each step is entered', () => {
    const clock = new TourClock(plan);
    const entered: string[] = [];
    for (let i = 0; i < 400; i++) {
      const at = clock.advance(0.1);
      if (at.entered) entered.push(at.done ? 'done' : `${at.pass.id}/${at.step.id}`);
    }
    expect(entered).toEqual(['full/ranch', 'full/barn', 'capped/ranch', 'capped/barn', 'done']);
  });
});
