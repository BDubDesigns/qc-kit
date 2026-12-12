/**
 * perf: frame rates. `FrameRecorder` turns a game's frames into a per-screen summary in its log;
 * `frameStats` and `combineSamples` do the sums; `tourAt` and `TourClock` run a self-driving
 * frame-rate tour. Pure (no DOM, no three.js).
 */
export {
  combineSamples,
  FrameRecorder,
  frameStats,
  percentile,
  timingStats,
  type CombinedStats,
  type FrameSample,
  type FrameStats,
  type RecorderRules,
} from './frames.ts';
export {
  TourClock,
  tourAt,
  tourSeconds,
  type TourPass,
  type TourPlan,
  type TourPoint,
  type TourStep,
} from './tour.ts';
