/**
 * The secret way into a debug menu: a pattern of quick taps in the screen's corners (say
 * top-left, top-left, top-right, top-right, top-left). A small child mashing one corner, or
 * tapping round the game, won't hit it by accident; a grown-up who knows it can, on any phone.
 * Pure: where a tap lands is worked out here from numbers, the listening is in `watchCorners`.
 */

export type Corner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

export const CORNERS: readonly Corner[] = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];

/** The pattern and how it's tapped. A game keeps these in its data. */
export interface GestureRules {
  /** The corners to tap, in order. At least 3, using at least 2 corners, is hard to hit by luck. */
  pattern: readonly Corner[];
  /** The longest the whole pattern may take, first tap to last (ms). */
  windowMs: number;
  /** How far into the screen a corner reaches (CSS px, square). */
  cornerPx: number;
}

/** Which corner of `box` the point (CSS px) is in, within `size` px of it, or null. */
export function cornerOf(
  x: number,
  y: number,
  box: { left: number; top: number; right: number; bottom: number },
  size: number,
): Corner | null {
  const left = x >= box.left && x <= box.left + size;
  const right = x <= box.right && x >= box.right - size;
  const top = y >= box.top && y <= box.top + size;
  const bottom = y <= box.bottom && y >= box.bottom - size;
  if (top && left) return 'top-left';
  if (top && right) return 'top-right';
  if (bottom && left) return 'bottom-left';
  if (bottom && right) return 'bottom-right';
  return null;
}

/**
 * Counts taps toward the pattern: `tap(corner, now)` is true on the tap that completes it (the
 * last `pattern.length` taps were the pattern, within `windowMs`), and it starts over then. A tap
 * anywhere else (`null`) breaks the run.
 */
export class CornerPattern {
  readonly #rules: Pick<GestureRules, 'pattern' | 'windowMs'>;
  #taps: { corner: Corner | null; at: number }[] = [];

  constructor(rules: Pick<GestureRules, 'pattern' | 'windowMs'>) {
    this.#rules = rules;
  }

  tap(corner: Corner | null, now: number): boolean {
    const { pattern, windowMs } = this.#rules;
    this.#taps.push({ corner, at: now });
    if (this.#taps.length > pattern.length) this.#taps.shift();
    if (this.#taps.length < pattern.length) return false;
    const first = this.#taps[0];
    const matches = this.#taps.every((tap, index) => tap.corner === pattern[index]);
    if (!matches || !first || now - first.at > windowMs) return false;
    this.#taps = [];
    return true;
  }

  reset(): void {
    this.#taps = [];
  }
}

/** Problems with gesture rules, in words (none when they're fine): for a game's data checks. */
export function gestureProblems(rules: GestureRules): string[] {
  const problems: string[] = [];
  if (rules.pattern.length < 3) problems.push('the pattern needs at least 3 taps');
  if (new Set(rules.pattern).size < 2) problems.push('the pattern needs at least 2 corners');
  if (rules.windowMs <= 0) problems.push('windowMs must be more than 0');
  if (rules.cornerPx <= 0) problems.push('cornerPx must be more than 0');
  return problems;
}
