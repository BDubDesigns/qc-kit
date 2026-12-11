/**
 * Digging a hole with a shovel and pushing its dirt back in by hand, as numbers only (no rendering:
 * a game passes its own numbers in, from its data). Draw it with `./soil.ts` (SoilPatch), which
 * takes the heaps this keeps.
 *
 * From Unicorn Ranch's planting (Dec 2026), itself ported from Empty Your Warchest's farming
 * station (its dig.ts and cover.ts, whose feel Brandon likes): the dug dirt lies round the hole's
 * rim in `sectors` heaps, and a stroke inward over one pushes that wedge of the pile into the hole,
 * some from its neighbours too. Made for a five-year-old (Brandon, Dec 9): no ring to dig to and
 * nothing to get wrong. The hole is dug by dragging the shovel's blade toward the player through
 * the soil, so many metres of it dig it all the way, a stroke at a time; nothing fills it back in
 * but the cover, and the cover only ever pushes dirt in.
 *
 * Points are on the ground, in metres from the hole's middle: x across, z toward the player (down
 * the screen, seen from where they stand). Plain immutable values: every function returns a new
 * one (or the one it was given, when nothing changes).
 */

/** A point on the ground, in metres from the hole's middle: x across, z toward the player. */
export interface PlotPoint {
  readonly x: number;
  readonly z: number;
}

/**
 * Digging: the blade dragged toward the player through the soil within `reach` (m) of the hole's middle
 * digs `perMetre` of the hole (a share, 0 to 1) a metre.
 */
export interface DigRules {
  perMetre: number;
  reach: number;
}

/**
 * Covering: the dug dirt lies round the rim in `sectors` heaps. A stroke inward pushes
 * `pushPerMetre` heaps a metre of the heap it's over into the hole, and `spread` of that from each
 * heap beside it; only the part of it within `reach` (m) of the hole's middle counts (where the
 * dirt is), so a stroke from farther out counts from there on. It's covered once `need` of the
 * dirt is back in.
 */
export interface CoverRules {
  sectors: number;
  pushPerMetre: number;
  spread: number;
  need: number;
  reach: number;
}

/**
 * The blade moved from `from` to `to`: how much more of the hole that dug (a share). Only the way
 * toward the player counts (a stroke down the screen), and only within reach of the hole; any speed, any
 * angle, lifted or not between strokes.
 */
export function dugBy(from: PlotPoint, to: PlotPoint, rules: DigRules): number {
  const toward = to.z - from.z;
  if (toward <= 0) return 0;
  const midX = (from.x + to.x) / 2;
  const midZ = (from.z + to.z) / 2;
  if (Math.hypot(midX, midZ) > rules.reach) return 0;
  return toward * rules.perMetre;
}

/** How dug the hole is after the blade moved from `from` to `to` (0 to 1, never less than it was). */
export function digMore(dug: number, from: PlotPoint, to: PlotPoint, rules: DigRules): number {
  return Math.min(1, dug + dugBy(from, to, rules));
}

/** The dug dirt round the rim: a full heap in each sector (1 each), the first at +x, round toward +z. */
export function fullHeaps(rules: Pick<CoverRules, 'sectors'>): number[] {
  return Array.from({ length: rules.sectors }, () => 1);
}

/** The heap a point is over: the sector its angle round the hole's middle is in. */
export function heapAt(point: PlotPoint, sectors: number): number {
  const turn = (Math.atan2(point.z, point.x) / (Math.PI * 2) + 1) % 1;
  return Math.round(turn * sectors) % sectors;
}

/** A heap's middle, as an angle round the hole (radians from +x toward +z). */
export function heapAngle(heap: number, sectors: number): number {
  return (heap / sectors) * Math.PI * 2;
}

/**
 * The player's hand moved from `from` to `to`: whatever of that went in toward the hole's middle within
 * reach pushes the heap it's over in (and some of the heaps either side). Returns the heaps after
 * it (the same array if nothing moved) and how much went in (in heaps).
 */
export function push(
  heaps: readonly number[],
  from: PlotPoint,
  to: PlotPoint,
  rules: CoverRules,
): { heaps: readonly number[]; moved: number } {
  const r0 = Math.min(Math.hypot(from.x, from.z), rules.reach);
  const r1 = Math.min(Math.hypot(to.x, to.z), rules.reach);
  if (r1 >= r0) return { heaps, moved: 0 };
  const amount = (r0 - r1) * rules.pushPerMetre;
  const sectors = heaps.length;
  const heap = heapAt(from, sectors);
  const next = heaps.slice();
  let moved = 0;
  for (const [offset, share] of [
    [0, 1],
    [-1, rules.spread],
    [1, rules.spread],
  ] as const) {
    const index = (heap + offset + sectors) % sectors;
    const left = next[index] ?? 0;
    const take = Math.min(left, amount * share);
    next[index] = left - take;
    moved += take;
  }
  return moved > 0 ? { heaps: next, moved } : { heaps, moved: 0 };
}

/** The share of the dug dirt back in the hole (0 to 1). */
export function filled(heaps: readonly number[]): number {
  if (heaps.length === 0) return 1;
  const left = heaps.reduce((sum, heap) => sum + heap, 0);
  return 1 - left / heaps.length;
}

/** How far it's covered toward done (0 to 1): `need` of the dirt in is all the way. */
export function coveredShare(heaps: readonly number[], rules: Pick<CoverRules, 'need'>): number {
  return Math.min(1, filled(heaps) / rules.need);
}

/** Whether enough of the dirt is back in for the hole to count as covered. */
export function isCovered(heaps: readonly number[], rules: Pick<CoverRules, 'need'>): boolean {
  return filled(heaps) >= rules.need - 1e-9;
}
