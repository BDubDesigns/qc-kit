/**
 * The secret way into a debug menu: a pattern of quick taps in the screen's corners (say
 * top-left, top-left, top-right, top-right, top-left). A small child mashing one corner, or
 * tapping round the game, won't hit it by accident; a grown-up who knows it can, on any phone.
 * Pure: where a tap lands is worked out here from numbers, the listening is in `watchCorners`.
 */
export type Corner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
export declare const CORNERS: readonly Corner[];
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
export declare function cornerOf(x: number, y: number, box: {
    left: number;
    top: number;
    right: number;
    bottom: number;
}, size: number): Corner | null;
/**
 * Counts taps toward the pattern: `tap(corner, now)` is true on the tap that completes it (the
 * last `pattern.length` taps were the pattern, within `windowMs`), and it starts over then. A tap
 * anywhere else (`null`) breaks the run.
 */
export declare class CornerPattern {
    #private;
    constructor(rules: Pick<GestureRules, 'pattern' | 'windowMs'>);
    tap(corner: Corner | null, now: number): boolean;
    reset(): void;
}
/** Problems with gesture rules, in words (none when they're fine): for a game's data checks. */
export declare function gestureProblems(rules: GestureRules): string[];
