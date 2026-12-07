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
export function gridPoints(region: Region, step: number): ScreenPoint[] {
  if (!(step > 0)) throw new Error(`hit-map: step must be more than 0 (it's ${String(step)})`);
  const points: ScreenPoint[] = [];
  for (let y = region.y; y <= region.y + region.height + 1e-9; y += step) {
    for (let x = region.x; x <= region.x + region.width + 1e-9; x += step) {
      points.push({ x, y });
    }
  }
  return points;
}

/** How many of a sweep's points hit. */
export function countHits(points: readonly Probed[]): number {
  return points.filter((p) => p.hit).length;
}

/**
 * Which points a check got wrong: ones that should hit but missed, and ones that shouldn't but
 * hit. Each list keeps the points' own names (or their positions) so a failure says where.
 */
export function mismatches(
  expected: { hit: readonly ScreenPoint[]; miss: readonly ScreenPoint[] },
  got: { hit: readonly boolean[]; miss: readonly boolean[] },
): { missed: ScreenPoint[]; hitWrongly: ScreenPoint[] } {
  return {
    missed: expected.hit.filter((_, i) => got.hit[i] !== true),
    hitWrongly: expected.miss.filter((_, i) => got.miss[i] !== false),
  };
}

/** A point's name in a failure message: its label if it has one, else where it is. */
export function describePoint(p: ScreenPoint & { label?: string }): string {
  const at = `(${Math.round(p.x).toString()}, ${Math.round(p.y).toString()})`;
  return p.label ? `${p.label} ${at}` : at;
}
