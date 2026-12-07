/**
 * The pure half of hit-map: the grid of points to sweep, and what a sweep or a check found. No
 * Playwright, so it's unit tested (tests/hitMapGrid.test.ts); index.ts beside it drives the page.
 */
/** A point on the screen, in CSS px from the page's top left. */
export interface ScreenPoint {
    x: number;
    y: number;
}
/** A part of the screen, in CSS px. */
export interface Region {
    x: number;
    y: number;
    width: number;
    height: number;
}
/** One point of a sweep, and whether the game counted it as a hit. */
export interface Probed extends ScreenPoint {
    hit: boolean;
}
/**
 * The points to sweep: every `step` px across and down the region, edges included, row by row
 * (top to bottom, left to right), so a drag between them moves a step at a time.
 */
export declare function gridPoints(region: Region, step: number): ScreenPoint[];
/** How many of a sweep's points hit. */
export declare function countHits(points: readonly Probed[]): number;
/**
 * Which points a check got wrong: ones that should hit but missed, and ones that shouldn't but
 * hit. Each list keeps the points' own names (or their positions) so a failure says where.
 */
export declare function mismatches(expected: {
    hit: readonly ScreenPoint[];
    miss: readonly ScreenPoint[];
}, got: {
    hit: readonly boolean[];
    miss: readonly boolean[];
}): {
    missed: ScreenPoint[];
    hitWrongly: ScreenPoint[];
};
/** A point's name in a failure message: its label if it has one, else where it is. */
export declare function describePoint(p: ScreenPoint & {
    label?: string;
}): string;
