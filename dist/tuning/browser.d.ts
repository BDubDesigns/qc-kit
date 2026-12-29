/**
 * tuning on the screen: a sign that it's on with this device's code, the panel of sliders, and a note
 * of each change that comes in from away. It keeps its own place on the device, so a reload carries on
 * where it was. All it knows of the game is its data and its log.
 */
import type { Log } from '../logs/logger.ts';
import { type TuningRules } from './dials.ts';
import { type Source } from './remote.ts';
export { tuningCss } from './style.ts';
export interface TuningOptions {
    /** Where the sign, the note and the panel go (usually `document.body`). */
    root: HTMLElement;
    /** The game's validated data. The dials are written straight into it, so the game must read it live. */
    data: object;
    rules: TuningRules;
    /** The playtest log: every change goes in it, and how things were set. */
    logger: Log;
    /** Where this device keeps its code and its changes. One for each game on a site. */
    storageKey: string;
    /** A line under a page's tabs, worked out from how it's tuned now. '' for none. */
    note?: (group: string) => string;
    /** Sends the playtest log and says how that went. With it, the panel has a Send log button. */
    send?: () => Promise<string>;
    /** Called as the panel opens and closes (to stop the game taking the same touches, say). */
    onOpen?: () => void;
    onClose?: () => void;
    /** Adds the kit's stylesheet once (default true). False when the game styles it all itself. */
    style?: boolean;
    /** Where changes from away come from. Default: the game's own site, at `rules.url`. */
    source?: (code: string) => Source;
}
/** Live tuning for one game, off until somebody switches it on. */
export declare class Tuning {
    #private;
    /** This device's code as it's said (Moose 42), and as it's sent to (moose-42). */
    readonly name: string;
    readonly code: string;
    /** On the screen while it's on. A press brings the panel up. */
    readonly sign: HTMLButtonElement;
    readonly news: HTMLParagraphElement;
    readonly panel: HTMLElement;
    constructor(options: TuningOptions);
    get on(): boolean;
    /** Off, the game's just as it shipped and nothing's asked of anybody. It's remembered either way. */
    set on(on: boolean);
    get isOpen(): boolean;
    /** Brings the sliders up, while it's on. Returns what a controller should have picked. */
    open(): HTMLElement | null;
    close(): void;
    /** Asks for the newest right now, and says what came. For a button, a key or a controller. */
    load(): Promise<void>;
    /** Logs how it's all set, at the start of a round or a drive, say, so the log explains what follows. */
    logNow(): void;
}
/** Puts live tuning on the page. It's off, and out of sight, until `on` is set (then remembered). */
export declare const mountTuning: (options: TuningOptions) => Tuning;
