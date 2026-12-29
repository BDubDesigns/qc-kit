/**
 * tuning's dials: the numbers in a game's data that can be turned while it runs. The game lists them
 * in its own data; nothing here knows which game it's in.
 */
export interface Dial {
    /** Where the number lives in the game's data, such as `drive.steer.perS`. That's its name everywhere. */
    id: string;
    /** What it's called on the screen, and a few words on what turning it does. */
    name: string;
    says: string;
    /** How far it can be turned, and by how much at a time, in the units on the screen. */
    min: number;
    max: number;
    step: number;
    /** What comes after the number on the screen, with its own space if it wants one. */
    unit: string;
    /** What the data's number is multiplied by to get the one on the screen: 2.237 shows m/s as mph. */
    times: number;
}
/** Dials that belong together, on one page of the panel. */
export interface DialGroup {
    name: string;
    dials: readonly Dial[];
}
/** Every dial that's been turned, and what to, in the units on the screen. The rest are the game's own. */
export type Turned = Readonly<Record<string, number>>;
/** The data's number for a dial, or undefined where there isn't one. */
export declare function readAt(data: object, id: string): number | undefined;
/** Puts a number in the data, where one already is. */
export declare function writeAt(data: object, id: string, value: number): void;
/** As many places as the dial's steps have. */
export declare function tidy(dial: Pick<Dial, 'step'>, value: number): number;
/** A dial's number as it's read out, such as `85 mph`. */
export declare const say: (dial: Pick<Dial, "step" | "unit">, value: number) => string;
/** What's wrong with a list of dials for this data, in words, by dial. Nothing when it's fine. */
export declare function dialProblems(data: object, groups: readonly DialGroup[]): string[];
/** What a game says about its live tuning, in its own data (README: tuning). */
export interface TuningRules {
    /** The game's name in the database, such as `snow-day`. One database can serve every game. */
    game: string;
    /** Where the site answers with changes (`functions/api/tuning.ts`), such as `./api/tuning`. */
    url: string;
    /** How often it asks while it's on (s), and the slowest it gets when there's no answer. */
    everyS: number;
    slowestS: number;
    /** How many changes this device remembers, for undo and "how was it five minutes ago". */
    keep: number;
    /** How long word of a change stays on the screen (s). */
    newsS: number;
    /** The panel's heading, and a page of dials for each group. */
    title: string;
    groups: readonly DialGroup[];
    /** The words a device's code starts with. The kit has its own (`CODE_WORDS`). */
    words?: readonly string[];
}
/** A device's code, such as `moose-42`: easy to say on a call, and to type. */
export declare const CODE: RegExp;
/** Short, and hard to mishear. */
export declare const CODE_WORDS: readonly string[];
/** Everything wrong with a game's tuning rules, in words, for its data checks. Nothing when it's fine. */
export declare function tuningProblems(data: object, rules: Pick<TuningRules, 'groups' | 'words'>): string[];
