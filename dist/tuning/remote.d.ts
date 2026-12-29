import type { Tuner } from './tuner.ts';
/**
 * One change made from away. Every change is a record of its own, numbered as it's made, and none is
 * ever altered. The game asks for whatever's come since the last one it had.
 */
export interface Sent {
    n: number;
    /** A dial's id, or `undo`, `back` or `reset`. */
    what: string;
    /** What to turn it to, in the units on the screen (null: the game's own). For `back`, how many minutes. */
    value: number | null;
    /** How long ago it was sent (s), by the clock where it's kept. */
    ago: number;
}
export type Answer = {
    ok: true;
    sent: Sent[];
} | {
    ok: false;
    why: 'unset' | 'offline';
};
/** Where changes from away come from. Another way of getting them here is another one of these. */
export type Source = (after: number) => Promise<Answer>;
/** Asks the game's own site (`@qcfailed/kit/tuning/endpoint`). */
export declare function siteSource(url: string, code: string, get?: typeof fetch): Source;
/** Does what was sent, in order. Returns what it couldn't do: a dial it doesn't know, or a wild number. */
export declare function obey(tuner: Tuner, sent: readonly Sent[], nowMs?: number): string[];
/** How it's going: not listening, asking for the first time, up to date, nowhere to ask, or no answer. */
export type Hearing = 'off' | 'asking' | 'listening' | 'unset' | 'offline';
/** The page, as far as this cares: whether anybody can see it, and when that changes. */
export interface Watched {
    hidden: () => boolean;
    changed: (tell: () => void) => void;
}
export interface ListenerHooks {
    /** The last change it's had. */
    after: () => number;
    heard: (sent: Sent[]) => void;
    hearing: (how: Hearing) => void;
}
/**
 * Asks for changes every so often, but only while it's switched on and the page is showing. With no
 * answer it asks less and less often, so a game with nowhere to ask hardly tries.
 */
export declare class Listener {
    #private;
    constructor(source: Source, rules: {
        everyS: number;
        slowestS: number;
    }, hooks: ListenerHooks, page: Watched);
    get hearing(): Hearing;
    start(): void;
    stop(): void;
    /** Asks right now, instead of waiting for the next turn. Returns how many changes there were. */
    ask(): Promise<number | null>;
}
