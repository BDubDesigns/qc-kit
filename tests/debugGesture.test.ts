import { describe, expect, it } from 'vitest';
import { cornerOf, CornerPattern, gestureProblems } from '../src/debug-menu/gesture.ts';

const box = { left: 0, top: 0, right: 360, bottom: 640 };
const pattern = ['top-left', 'top-left', 'top-right', 'top-right', 'top-left'] as const;

describe('corner taps', () => {
  it('finds the corner a tap is in', () => {
    expect(cornerOf(10, 10, box, 60)).toBe('top-left');
    expect(cornerOf(350, 5, box, 60)).toBe('top-right');
    expect(cornerOf(5, 630, box, 60)).toBe('bottom-left');
    expect(cornerOf(355, 635, box, 60)).toBe('bottom-right');
    expect(cornerOf(180, 10, box, 60)).toBeNull();
  });

  it('opens on the pattern tapped in time', () => {
    const taps = new CornerPattern({ pattern, windowMs: 3000 });
    const results = pattern.map((corner, i) => taps.tap(corner, i * 300));
    expect(results).toEqual([false, false, false, false, true]);
  });

  it("doesn't open for one corner mashed, a tap elsewhere in the middle, or too slow", () => {
    const mash = new CornerPattern({ pattern, windowMs: 3000 });
    expect(Array.from({ length: 30 }, (_, i) => mash.tap('top-left', i * 50))).not.toContain(true);

    const broken = new CornerPattern({ pattern, windowMs: 3000 });
    const withMiss = ['top-left', 'top-left', null, 'top-right', 'top-right', 'top-left'] as const;
    expect(withMiss.map((corner, i) => broken.tap(corner, i * 100))).not.toContain(true);

    const slow = new CornerPattern({ pattern, windowMs: 1000 });
    expect(pattern.map((corner, i) => slow.tap(corner, i * 400))).not.toContain(true);
  });

  it('opens when the pattern follows other taps', () => {
    const taps = new CornerPattern({ pattern, windowMs: 3000 });
    taps.tap('bottom-right', 0);
    taps.tap('top-left', 100);
    const results = pattern.map((corner, i) => taps.tap(corner, 200 + i * 100));
    expect(results.at(-1)).toBe(true);
  });

  it('checks the rules', () => {
    expect(gestureProblems({ pattern, windowMs: 3000, cornerPx: 60 })).toEqual([]);
    expect(
      gestureProblems({ pattern: ['top-left', 'top-left'], windowMs: 0, cornerPx: 60 }),
    ).toHaveLength(3);
  });
});
