/**
 * logs in the browser: where a phone keeps its log (IndexedDB), the errors it logs by itself,
 * sending the log home (`/api/logs`), and saving it as a file. The pure half is
 * `@qcfailed/kit/logs`.
 */
import { EventLogger, type EventSink, type Log, type LogEvent } from './logger.ts';
import { byteLength, type UploadRules } from './upload.ts';
/**
 * Keeps log events on the device in IndexedDB (far more room than localStorage), across page
 * loads, so one Send covers yesterday's play too. On opening it deletes the oldest events past
 * `keepEvents`, so a phone played for weeks doesn't fill up.
 */
export declare function openIndexedDbSink(dbName: string, keepEvents: number): Promise<EventSink>;
export interface StartOptions {
    /** The IndexedDB database's name: one per game (`unicorn-ranch-logs`). */
    dbName: string;
    /** The most events kept on the phone (oldest go first). */
    keepEvents: number;
    /** The build, as `branch @ commit` (`buildLabel`). */
    build: string;
    /** More for `session.start` (the game's version, its save version…). Plain JSON values. */
    start?: Record<string, unknown>;
    /** The screen the player is on now, added to every error logged (`app.error`). */
    screen?: () => string;
}
/**
 * Opens the phone's log and starts logging: `session.start` (the build, the browser, the screen's
 * size and pixel ratio), then JS errors and failed promises by themselves (`watchForErrors`).
 * Storage that won't open (private mode, a full disk) falls back to memory and logs why
 * (`logger.memoryFallback`): logging must never stop a game.
 */
export declare function startLogger(options: StartOptions): Promise<EventLogger>;
/** An error as plain values: its message and stack. */
export declare function described(error: unknown): {
    message: string;
    stack: string;
};
/**
 * Logs JS errors (`app.error`), failed promises nobody caught (`app.rejection`) and files that
 * didn't load (`app.loadError`), with the screen they happened on. Returns a function that stops.
 */
export declare function watchForErrors(logger: Log, screen?: () => string): () => void;
export type SendResult = {
    ok: true;
    code: string;
    bytes: number;
    dropped: number;
} | {
    ok: false;
    error: string;
    bytes: number;
    dropped: number;
};
/**
 * Posts `events` as a log export to `endpoint` (default `/api/logs`), leaving out the oldest if
 * they'd go over `rules.maxBytes`. Never throws: a failure comes back as `{ ok: false, error }`,
 * in words to show on the phone.
 */
export declare function sendLogs(events: readonly LogEvent[], build: string, rules: Pick<UploadRules, 'maxBytes'>, endpoint?: string): Promise<SendResult>;
/**
 * The log as a file, `<prefix>-20261211-1342.json.txt`: JSON, named .txt because Chrome on Android
 * won't share .json files (they're not on its Web Share list) but will share plain text.
 */
export declare function logFile(events: readonly LogEvent[], build: string, prefix: string): File;
export type SaveResult = 'shared' | 'downloaded' | 'cancelled';
/**
 * Saves a file off the phone: its share sheet where there is one (Save to Files, Drive, a
 * message), otherwise the browser's download. Must be called straight from a tap: phones only
 * share right after one.
 */
export declare function saveFile(file: File): Promise<SaveResult>;
/** Megabytes, to one place, for showing a log's size. */
export declare const megabytes: (bytes: number) => string;
export { byteLength };
