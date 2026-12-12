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
export type TourPoint = {
    done: true;
} | {
    done: false;
    pass: TourPass;
    passIndex: number;
    step: TourStep;
    stepIndex: number;
    /** Seconds into this step. */
    intoS: number;
};
/** How long the whole tour takes (s): every step, every pass. */
export declare function tourSeconds(plan: TourPlan): number;
/** Where the tour is `seconds` after it started. */
export declare function tourAt(plan: TourPlan, seconds: number): TourPoint;
/**
 * Follows a tour as time passes: `advance(dtS)` says where it is and whether it just moved to a
 * new step (`entered`), so the game takes the player there once, not every frame.
 */
export declare class TourClock {
    #private;
    readonly plan: TourPlan;
    constructor(plan: TourPlan);
    get seconds(): number;
    advance(dtS: number): TourPoint & {
        entered: boolean;
    };
}
