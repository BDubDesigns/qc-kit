/**
 * debug-menu: a hidden menu for grown-ups, opened by a secret pattern of corner taps, with the
 * playtest log's "Send logs" (shows a short code to quote) and "Save logs to a file", plus
 * whatever sections the game adds. It never shows a button: on a child's own link, nothing hints
 * it's there. From Empty Your Warchest's debug menu (Nov 2026).
 */
import type { EventLogger } from '../logs/logger.ts';
import { type SendResult } from '../logs/browser.ts';
import type { UploadRules } from '../logs/upload.ts';
import { type GestureRules } from './gesture.ts';
export { cornerOf, CornerPattern, CORNERS, gestureProblems, type Corner, type GestureRules, } from './gesture.ts';
export { debugMenuCss } from './style.ts';
/** A button the game adds. `run` gets `say`, to put a line in the menu's status. */
export interface DebugItem {
    label: string;
    run: (say: (message: string) => void) => void;
}
/** A section the game adds: a heading, a line about it, its buttons. */
export interface DebugSection {
    title: string;
    note?: string;
    items: readonly DebugItem[];
}
export interface DebugMenuOptions {
    /** Where the panel goes (usually `document.body`); its corners are where the pattern's tapped. */
    root: HTMLElement;
    logger: EventLogger;
    /** The build, as `branch @ commit`: shown at the top and sent with the log. */
    build: string;
    /** The upload's size cap (the same data the endpoint has). */
    upload: Pick<UploadRules, 'maxBytes'>;
    /** Where Send logs posts. Default `/api/logs`. */
    endpoint?: string;
    /** The saved file's name starts with this (`unicorn-ranch-log`). */
    filePrefix: string;
    /** The secret pattern. */
    gesture: GestureRules;
    /** The panel's heading. Default "Debug". */
    title?: string;
    /** The game's own sections, after the logs. */
    sections?: readonly DebugSection[];
    /** Adds the kit's stylesheet once (default true). False when the game styles it all itself. */
    style?: boolean;
    /** Called as it opens and closes (to pause the game behind it, say). */
    onOpen?: () => void;
    onClose?: () => void;
    /** Called before the log is read to send or save (to flush a frame recorder, say). */
    beforeExport?: () => void;
}
export interface DebugMenu {
    readonly panel: HTMLElement;
    readonly isOpen: boolean;
    open(via?: string): void;
    close(): void;
    /** Sends the whole log now, as the menu's button does (and shows the code if it's open). */
    send(): Promise<SendResult>;
    /** Stops listening for the pattern and takes the panel away. */
    destroy(): void;
}
/**
 * Listens for the pattern on the window (capture phase, passive): it stops nothing, so every tap
 * still reaches the game. Returns a function that stops listening.
 */
export declare function watchCorners(area: HTMLElement, rules: GestureRules, onPattern: () => void): () => void;
/** Builds the menu (hidden) and starts listening for the pattern. */
export declare function mountDebugMenu(options: DebugMenuOptions): DebugMenu;
