/**
 * hit-map: tests and maps of where a tap, drag or aim counts as a hit, by asking the game itself.
 *
 * Born from Unicorn Ranch's hose (Dec 2026): "aiming into the trough doesn't fill it". A map of
 * every finger point, green where the game said "fills", turned that into three exact bugs (a
 * stand-in plane instead of the trough's real shape, the gap under it, its feet) in minutes. The
 * same question comes up in every game with a target: a brush on a coat, food to a mouth, a tap on
 * a picture word, any hit box. The game answers it through its own test hook (`probe`); this
 * sweeps the finger, waits real frames, draws the map and reports what was wrong.
 *
 * Lessons (Notion: QC Failed, Testing playbook): wait animation frames after a move, never a
 * guessed timeout (a map read a frame early shows holes that aren't there); check points chosen
 * from the target's own shape (in the opening, on its wall, under it, at its edges); and see a
 * regression check fail on the old code before trusting it.
 */
import type { Page } from '@playwright/test';
import { countHits, describePoint, gridPoints, mismatches, type Probed, type Region, type ScreenPoint } from './grid.ts';
export { countHits, describePoint, gridPoints, mismatches, type Probed, type Region, type ScreenPoint, };
/** Asks the game whether the finger, where it is now, makes a hit (usually a ?test hook). */
export type Probe = (page: Page) => Promise<boolean>;
export interface ProbeOptions {
    /** Asks the game whether it's a hit. */
    probe: Probe;
    /**
     * Where the finger goes for a point, when the game aims somewhere else than under the finger
     * (a hose that aims a finger's width above it, say). Default: right on the point.
     */
    finger?: (point: ScreenPoint) => ScreenPoint;
    /** How many animation frames to let the game see the finger before asking (default 3). */
    frames?: number;
}
/**
 * Waits `count` of the page's animation frames, so the game has drawn (and decided) what the
 * last input did. A timeout is a guess: too short reads stale state on a slow machine.
 */
export declare function nextFrames(page: Page, count?: number): Promise<void>;
/**
 * Presses a finger (the mouse) at a point, nudges it so the game sees a move there, waits a few
 * frames and asks the game, then lifts it. Each point is a fresh press, as a player's would be.
 */
export declare function probeAt(page: Page, point: ScreenPoint, options: ProbeOptions): Promise<boolean>;
/**
 * Sweeps the finger over a region, a step at a time in one long drag (quicker than a press per
 * point), and asks the game at each point. For a picture of what counts (drawHitMap) or a coverage
 * number; for a test's pass or fail, checkHits with chosen points is clearer.
 */
export declare function hitMap(page: Page, region: Region, step: number, options: ProbeOptions): Promise<{
    points: Probed[];
    hits: number;
}>;
/**
 * Screenshots the page with a sweep's points drawn over it: green where it hit, red where it
 * didn't (only the hits, with `hitsOnly`, which reads better over a busy scene). The dots are
 * drawn in the page on a canvas laid over it, then taken away, so nothing else is needed.
 */
export declare function drawHitMap(page: Page, points: readonly Probed[], path: string, options?: {
    hitsOnly?: boolean;
    radius?: number;
}): Promise<void>;
/** A point a check names, so a failure says which one ("the back wall", not "(212, 301)"). */
export type CheckPoint = ScreenPoint & {
    label?: string;
};
/**
 * Presses at each point and checks the game counts the `hit` ones and not the `miss` ones. Throws
 * one error listing every point it got wrong, so a failing test shows the whole picture at once.
 */
export declare function checkHits(page: Page, points: {
    hit: readonly CheckPoint[];
    miss: readonly CheckPoint[];
}, options: ProbeOptions): Promise<void>;
