/**
 * A frame-rate tour's schedule: the screens to visit and how long on each, played once per pass
 * (each pass at its own pixel-ratio cap, say), on a budget phone nobody's holding. Pure: the game
 * asks `tourAt(plan, seconds)` each frame and, when the step changes, takes the player there.
 */

export interface TourStep {
  /** The screen it visits, as the game names it (also the frame recorder's `screen`). */
  id: string;
  /** How long it stays (s). */
  seconds: number;
}

export interface TourPass {
  /** What the summary calls it (`full`, `capped`). */
  id: string;
  /** The most pixels per CSS px this pass draws at; null for the game's own cap. */
  pixelRatioCap: number | null;
}

export interface TourPlan {
  steps: readonly TourStep[];
  passes: readonly TourPass[];
}

export type TourPoint =
  | { done: true }
  | {
      done: false;
      pass: TourPass;
      passIndex: number;
      step: TourStep;
      stepIndex: number;
      /** Seconds into this step. */
      intoS: number;
    };

/** How long the whole tour takes (s): every step, every pass. */
export function tourSeconds(plan: TourPlan): number {
  return plan.steps.reduce((sum, step) => sum + step.seconds, 0) * plan.passes.length;
}

/** Where the tour is `seconds` after it started. */
export function tourAt(plan: TourPlan, seconds: number): TourPoint {
  const lap = plan.steps.reduce((sum, step) => sum + step.seconds, 0);
  if (lap <= 0 || seconds < 0) return { done: true };
  const passIndex = Math.floor(seconds / lap);
  const pass = plan.passes[passIndex];
  if (!pass) return { done: true };
  let left = seconds - passIndex * lap;
  for (const [stepIndex, step] of plan.steps.entries()) {
    if (left < step.seconds) return { done: false, pass, passIndex, step, stepIndex, intoS: left };
    left -= step.seconds;
  }
  return { done: true };
}

/**
 * Follows a tour as time passes: `advance(dtS)` says where it is and whether it just moved to a
 * new step (`entered`), so the game takes the player there once, not every frame.
 */
export class TourClock {
  readonly plan: TourPlan;
  #seconds = 0;
  #at = '';

  constructor(plan: TourPlan) {
    this.plan = plan;
  }

  get seconds(): number {
    return this.#seconds;
  }

  advance(dtS: number): TourPoint & { entered: boolean } {
    this.#seconds += Math.max(0, dtS);
    const point = tourAt(this.plan, this.#seconds);
    const key = point.done ? 'done' : `${String(point.passIndex)}:${String(point.stepIndex)}`;
    const entered = key !== this.#at;
    this.#at = key;
    return { ...point, entered };
  }
}
