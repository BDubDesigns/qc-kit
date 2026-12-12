/**
 * Sending a phone's log to the game's `/api/logs`: what the phone sends, and how the endpoint
 * checks it and names it. Pure, so the phone (`sendLogs`), the Pages Function (`logsEndpoint`)
 * and the tests all share one copy.
 */
/** How uploads are taken and kept. Each game keeps these in its own data, validated with zod. */
export interface UploadRules {
    /** The biggest export the endpoint takes (bytes of JSON). Workers KV takes up to 25 MB. */
    maxBytes: number;
    /** How long an upload is kept before KV deletes it (days). */
    keepDays: number;
    /** Characters in the short code shown on the phone (and at the end of the key). At least 4. */
    codeLength: number;
    /** The most characters of the build's branch name kept in the key. */
    branchChars: number;
}
/** A log export, as "Save logs to a file" saves it and "Send logs" posts it. */
export interface LogExport {
    exportedAt: string;
    /** The build that sent it, as `branch @ commit` (`main @ 8a9b4fb`). */
    build: string;
    events: unknown[];
    /** Events left out (oldest first) to fit under the size cap. Absent when none were. */
    dropped?: number;
}
/** The export's JSON, unindented (it's a third smaller than the saved file's). */
export declare function logExportJson(events: readonly unknown[], build: string, now: Date, dropped?: number): string;
/** Bytes `text` takes as UTF-8. */
export declare function byteLength(text: string): number;
/**
 * The export of `events` that fits in `maxBytes`, leaving out the oldest events if it must (a
 * phone that's kept weeks of play still sends the latest). `dropped` says how many were left out.
 */
export declare function fitExport(events: readonly unknown[], build: string, now: Date, maxBytes: number): {
    json: string;
    bytes: number;
    dropped: number;
};
export type LogCheck = {
    ok: true;
    log: LogExport;
    bytes: number;
} | {
    ok: false;
    status: 400 | 413;
    error: string;
};
/** Whether `text` is a log export of at most `maxBytes`, and what it holds. */
export declare function checkLogExport(text: string, maxBytes: number): LogCheck;
/** No 0/O or 1/I/L, so a code read off a phone screen can't be misread. */
export declare const CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
/** A short code from `random` bytes (one a character), as shown on the phone after sending. */
export declare function uploadCode(random: Uint8Array, length: number): string;
/**
 * Where an upload is kept: `20261127-134800-main-K7QX`, the time (UTC) first so keys list in
 * order, then the build's branch (from `main @ 08074ec`), cleaned and cut to `branchChars`, then
 * the code. To find a log by its code, list the keys and take the one ending `-K7QX`.
 */
export declare function uploadKey(now: Date, build: string, code: string, branchChars: number): string;
/** A build's label, as the logs and the menu show it: `main @ 8a9b4fb`, or `dev` without one. */
export declare function buildLabel(branch: string | undefined, commit: string | undefined): string;
