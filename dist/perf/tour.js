/**
 * A frame-rate tour's schedule: the screens to visit and how long on each, played once per pass
 * (each pass at its own pixel-ratio cap, say), on a budget phone nobody's holding. Pure: the game
 * asks `tourAt(plan, seconds)` each frame and, when the step changes, takes the player there.
 */
/** How long the whole tour takes (s): every step, every pass. */
export function tourSeconds(plan) {
    return plan.steps.reduce((sum, step) => sum + step.seconds, 0) * plan.passes.length;
}
/** Where the tour is `seconds` after it started. */
export function tourAt(plan, seconds) {
    const lap = plan.steps.reduce((sum, step) => sum + step.seconds, 0);
    if (lap <= 0 || seconds < 0)
        return { done: true };
    const passIndex = Math.floor(seconds / lap);
    const pass = plan.passes[passIndex];
    if (!pass)
        return { done: true };
    let left = seconds - passIndex * lap;
    for (const [stepIndex, step] of plan.steps.entries()) {
        if (left < step.seconds)
            return { done: false, pass, passIndex, step, stepIndex, intoS: left };
        left -= step.seconds;
    }
    return { done: true };
}
/**
 * Follows a tour as time passes: `advance(dtS)` says where it is and whether it just moved to a
 * new step (`entered`), so the game takes the player there once, not every frame.
 */
export class TourClock {
    plan;
    #seconds = 0;
    #at = '';
    constructor(plan) {
        this.plan = plan;
    }
    get seconds() {
        return this.#seconds;
    }
    advance(dtS) {
        this.#seconds += Math.max(0, dtS);
        const point = tourAt(this.plan, this.#seconds);
        const key = point.done ? 'done' : `${String(point.passIndex)}:${String(point.stepIndex)}`;
        const entered = key !== this.#at;
        this.#at = key;
        return { ...point, entered };
    }
}
