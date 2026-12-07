import { describe, expect, it } from 'vitest';
import { countHits, describePoint, gridPoints, mismatches } from '../src/hit-map/grid.ts';

describe('hit-map grid', () => {
  it('covers the region a step at a time, edges included, row by row', () => {
    const points = gridPoints({ x: 10, y: 20, width: 20, height: 10 }, 10);
    expect(points).toEqual([
      { x: 10, y: 20 },
      { x: 20, y: 20 },
      { x: 30, y: 20 },
      { x: 10, y: 30 },
      { x: 20, y: 30 },
      { x: 30, y: 30 },
    ]);
  });

  it('keeps the far edge despite rounding in fractional steps', () => {
    const points = gridPoints({ x: 0, y: 0, width: 0.3, height: 0 }, 0.1);
    expect(points).toHaveLength(4);
  });

  it('refuses a step that would never finish', () => {
    expect(() => gridPoints({ x: 0, y: 0, width: 10, height: 10 }, 0)).toThrow(/step/);
    expect(() => gridPoints({ x: 0, y: 0, width: 10, height: 10 }, Number.NaN)).toThrow(/step/);
  });
});

describe('hit-map results', () => {
  it('counts the hits', () => {
    expect(
      countHits([
        { x: 0, y: 0, hit: true },
        { x: 1, y: 0, hit: false },
        { x: 2, y: 0, hit: true },
      ]),
    ).toBe(2);
  });

  it('lists the points a check got wrong, with their labels', () => {
    const wall = { x: 5, y: 6, label: 'the wall' };
    const opening = { x: 1, y: 2, label: 'the opening' };
    const back = { x: 3, y: 4 };
    const wrong = mismatches(
      { hit: [opening, back], miss: [wall] },
      { hit: [false, true], miss: [true] },
    );
    expect(wrong.missed).toEqual([opening]);
    expect(wrong.hitWrongly).toEqual([wall]);
  });

  it('names a point by its label and rounded position', () => {
    expect(describePoint({ x: 12.4, y: 7.6, label: 'the back wall' })).toBe(
      'the back wall (12, 8)',
    );
    expect(describePoint({ x: 3, y: 4 })).toBe('(3, 4)');
  });
});
