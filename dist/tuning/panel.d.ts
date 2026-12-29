import type { Tuner } from './tuner.ts';
export interface PanelHooks {
    /** A line under a group's name, worked out from how it's tuned now. '' for none. */
    note: (group: string) => string;
    /** Asks for changes from away right now. */
    load: () => void;
    copy: () => void;
    /** Sends the playtest log. Without it there's no button for it. */
    send: (() => void) | undefined;
    close: () => void;
}
/** Sliders for a tuner's dials, a page for each group of them. `mountTuning` (browser.ts) puts it up. */
export declare class TunePanel {
    #private;
    constructor(root: HTMLElement, tuner: Tuner, title: string, code: string, hooks: PanelHooks);
    /** On its way up, at whatever was turned from away if anything was. Returns what to pick first. */
    open(): HTMLElement | null;
    /** They've seen what came in. */
    closed(): void;
    /** How the listening's going, in words, and how the little lamp shows it. */
    status(words: string, lamp: string): void;
    /** Something to say for a moment, where the status goes. */
    tell(words: string, s?: number): void;
    /** Every slider and number, as things stand. */
    draw(): void;
}
