import { type Dial, type DialGroup, type Turned } from './dials.ts';
/** Who turned it: whoever's holding this device, or somebody with its code. */
export type Hand = 'here' | 'away';
export type How = 'set' | 'undo' | 'back' | 'reset';
/** One dial that moved, in the units on the screen. */
export interface Move {
    dial: Dial;
    from: number;
    to: number;
}
/**
 * How everything stood after each change, oldest first. Nothing's ever taken off the end: undoing is one
 * more change, so "how was it five minutes ago" always has an answer.
 */
export interface Stand {
    n: number;
    atMs: number;
    turned: Turned;
    /** What an undo from here goes back to (its `n`), or null with nothing to undo. */
    undo: number | null;
}
/**
 * Turns the dials. It writes straight into the data the game is reading, so a change is felt on the next
 * frame. Switched off, the data is exactly as it shipped.
 */
export declare class Tuner {
    #private;
    readonly groups: readonly DialGroup[];
    /** Turned from away since anybody last looked. */
    readonly fresh: Set<string>;
    /** Called after anything changes. */
    onChange: (moves: readonly Move[], how: How, by: Hand) => void;
    /** `kept` is the history from last time, if any. `keep` is how much of it to hold on to. */
    constructor(data: object, groups: readonly DialGroup[], keep: number, kept?: unknown);
    get on(): boolean;
    /** On, the dials are where they were left. Off, the game's just as it shipped. */
    set on(on: boolean);
    get turned(): Turned;
    /** The history, for keeping. */
    get line(): readonly Stand[];
    dial(id: string): Dial | undefined;
    /** The game's own number for a dial, and where it is now, in the units on the screen. */
    own(dial: Dial): number;
    now(dial: Dial): number;
    get canUndo(): boolean;
    /**
     * Turns some dials at once. Null is back to the game's own number. One it doesn't know, or a number
     * it can't be turned to, is left alone, and its id comes back.
     */
    set(to: Readonly<Record<string, number | null>>, by: Hand, atMs?: number): string[];
    /** Takes back the last change, whoever made it. */
    undo(by: Hand, atMs?: number): void;
    /** Puts everything back to how it stood at some time. */
    back(toMs: number, by: Hand, atMs?: number): void;
    /** The game's own numbers again. It can be undone too. */
    reset(by: Hand, atMs?: number): void;
    /** What's been turned, for reading or for putting in the game's data: one dial to a line. */
    words(): string;
}
