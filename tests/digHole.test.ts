import { describe, expect, it } from 'vitest';
import {
  coveredShare,
  digMore,
  dugBy,
  filled,
  fullHeaps,
  heapAngle,
  heapAt,
  isCovered,
  push,
  type CoverRules,
  type DigRules,
  type PlotPoint,
} from '../src/dig/hole.ts';

// Numbers of its own: a game passes its data in.
const dig: DigRules = { perMetre: 0.5, reach: 0.6 };
const cover: CoverRules = { sectors: 8, pushPerMetre: 4, spread: 0.35, need: 0.85, reach: 0.65 };

/** A point `r` m out from the hole's middle, `angle` radians round from +x toward +z. */
function at(r: number, angle: number): PlotPoint {
  return { x: Math.cos(angle) * r, z: Math.sin(angle) * r };
}

/** A stroke toward the player (+z) from `z0` to `z1` at `x`, in moves of 2 cm, digging as it goes. */
function stroke(dug: number, x: number, z0: number, z1: number): number {
  let from = { x, z: z0 };
  let d = dug;
  const steps = Math.round(Math.abs(z1 - z0) / 0.02);
  for (let i = 1; i <= steps; i++) {
    const to = { x, z: z0 + ((z1 - z0) * i) / steps };
    d = digMore(d, from, to, dig);
    from = to;
  }
  return d;
}

describe('digging a hole (dig/hole)', () => {
  it('digs as far as the blade is dragged toward the player, a little at a time', () => {
    expect(dugBy({ x: 0, z: -0.2 }, { x: 0, z: 0.2 }, dig)).toBeCloseTo(0.4 * dig.perMetre);
    // Smooth: many small moves dig as much as one big one.
    expect(stroke(0, 0, -0.2, 0.2)).toBeCloseTo(0.4 * dig.perMetre);
    // Slantwise, only the way toward the player counts.
    expect(dugBy({ x: -0.2, z: 0 }, { x: 0.2, z: 0.1 }, dig)).toBeCloseTo(0.1 * dig.perMetre);
  });

  it('is dug all the way by a few strokes down, and never more', () => {
    let dug = 0;
    let strokes = 0;
    while (dug < 1 && strokes < 50) {
      dug = stroke(dug, 0.05 * (strokes % 3), -0.25, 0.25);
      strokes++;
    }
    expect(dug).toBe(1);
    expect(strokes).toBe(Math.ceil(1 / (0.5 * dig.perMetre)));
    expect(stroke(1, 0, -0.25, 0.25)).toBe(1);
  });

  it('never undoes any: back up the screen, across, or outside its reach digs nothing', () => {
    expect(stroke(0.3, 0, 0.25, -0.25)).toBe(0.3);
    expect(digMore(0.3, { x: -0.3, z: 0 }, { x: 0.3, z: 0 }, dig)).toBe(0.3);
    expect(stroke(0.3, 0.75, -0.1, 0.1)).toBe(0.3);
  });
});

describe('covering it back in (dig/hole)', () => {
  it('lies round the rim in full heaps, one per sector', () => {
    const heaps = fullHeaps(cover);
    expect(heaps).toEqual(Array.from({ length: cover.sectors }, () => 1));
    expect(filled(heaps)).toBe(0);
    for (let k = 0; k < cover.sectors; k++) {
      expect(heapAt(at(0.4, heapAngle(k, cover.sectors)), cover.sectors)).toBe(k);
    }
  });

  it('pushes the wedge a stroke inward is over into the hole, some from either side', () => {
    const heaps = fullHeaps(cover);
    const angle = heapAngle(2, cover.sectors);
    const { heaps: after, moved } = push(heaps, at(0.45, angle), at(0.35, angle), cover);
    // 10 cm in: 0.4 of that heap, and a third of that from each beside it.
    expect(after[2]).toBeCloseTo(1 - 0.1 * cover.pushPerMetre);
    expect(after[1]).toBeCloseTo(1 - 0.1 * cover.pushPerMetre * cover.spread);
    expect(after[3]).toBeCloseTo(1 - 0.1 * cover.pushPerMetre * cover.spread);
    expect(after[6]).toBe(1);
    expect(moved).toBeCloseTo(0.1 * cover.pushPerMetre * (1 + 2 * cover.spread));
    // A new array: the heaps it was given stay as they were.
    expect(heaps[2]).toBe(1);
  });

  it('pushes nothing outward, round the rim, or out past the dirt', () => {
    const heaps = fullHeaps(cover);
    expect(push(heaps, at(0.2, 0), at(0.4, 0), cover)).toEqual({ heaps, moved: 0 });
    expect(push(heaps, at(0.4, 0), at(0.4, 0.5), cover)).toEqual({ heaps, moved: 0 });
    expect(push(heaps, at(0.9, 0), at(0.7, 0), cover)).toEqual({ heaps, moved: 0 });
  });

  it('counts a stroke from far out once it reaches the dirt (from anywhere on a plot)', () => {
    const heaps = fullHeaps(cover);
    const { heaps: after } = push(heaps, at(0.9, 0), at(0.55, 0), cover);
    expect(after[0]).toBeCloseTo(1 - (cover.reach - 0.55) * cover.pushPerMetre);
  });

  it('is covered after a stroke in from each side, never a heap below nothing', () => {
    let heaps: readonly number[] = fullHeaps(cover);
    let strokes = 0;
    for (const k of [0, 4, 2, 6, 1, 5, 3, 7]) {
      if (isCovered(heaps, cover)) break;
      const angle = heapAngle(k, cover.sectors);
      for (let r = 0.55; r > 0.06; r -= 0.03) {
        heaps = push(heaps, at(r, angle), at(r - 0.03, angle), cover).heaps;
      }
      strokes++;
    }
    expect(isCovered(heaps, cover)).toBe(true);
    expect(coveredShare(heaps, cover)).toBe(1);
    expect(strokes).toBeLessThanOrEqual(6);
    expect(Math.min(...heaps)).toBeGreaterThanOrEqual(0);
  });
});
