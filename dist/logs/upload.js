/**
 * Sending a phone's log to the game's `/api/logs`: what the phone sends, and how the endpoint
 * checks it and names it. Pure, so the phone (`sendLogs`), the Pages Function (`logsEndpoint`)
 * and the tests all share one copy.
 */
/** The export's JSON, unindented (it's a third smaller than the saved file's). */
export function logExportJson(events, build, now, dropped = 0) {
    const body = { exportedAt: now.toISOString(), build, events: [...events] };
    if (dropped > 0)
        body.dropped = dropped;
    return JSON.stringify(body);
}
/** Bytes `text` takes as UTF-8. */
export function byteLength(text) {
    return new TextEncoder().encode(text).length;
}
/**
 * The export of `events` that fits in `maxBytes`, leaving out the oldest events if it must (a
 * phone that's kept weeks of play still sends the latest). `dropped` says how many were left out.
 */
export function fitExport(events, build, now, maxBytes) {
    let json = logExportJson(events, build, now);
    let bytes = byteLength(json);
    if (bytes <= maxBytes)
        return { json, bytes, dropped: 0 };
    // Each event's size, so the cut is found in one pass rather than by trial.
    const sizes = events.map((event) => byteLength(JSON.stringify(event)) + 1);
    const overhead = byteLength(logExportJson([], build, now, events.length)) + 1;
    let kept = sizes.reduce((sum, size) => sum + size, 0);
    let dropped = 0;
    while (dropped < events.length && overhead + kept > maxBytes)
        kept -= sizes[dropped++] ?? 0;
    for (;;) {
        json = logExportJson(events.slice(dropped), build, now, dropped);
        bytes = byteLength(json);
        if (bytes <= maxBytes || dropped >= events.length)
            return { json, bytes, dropped };
        dropped++;
    }
}
const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
/** Whether `text` is a log export of at most `maxBytes`, and what it holds. */
export function checkLogExport(text, maxBytes) {
    const bytes = byteLength(text);
    if (bytes > maxBytes) {
        return { ok: false, status: 413, error: `Over ${String(maxBytes)} bytes` };
    }
    let parsed;
    try {
        parsed = JSON.parse(text);
    }
    catch {
        return { ok: false, status: 400, error: 'Not JSON' };
    }
    if (!isRecord(parsed))
        return { ok: false, status: 400, error: 'Not a log export' };
    const { exportedAt, build, events } = parsed;
    if (typeof exportedAt !== 'string' || Number.isNaN(Date.parse(exportedAt))) {
        return { ok: false, status: 400, error: 'exportedAt must be a date string' };
    }
    if (typeof build !== 'string' || build.length === 0) {
        return { ok: false, status: 400, error: 'build must be a string' };
    }
    if (!Array.isArray(events))
        return { ok: false, status: 400, error: 'events must be an array' };
    return { ok: true, log: { exportedAt, build, events: events }, bytes };
}
/** No 0/O or 1/I/L, so a code read off a phone screen can't be misread. */
export const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
/** A short code from `random` bytes (one a character), as shown on the phone after sending. */
export function uploadCode(random, length) {
    let code = '';
    for (let index = 0; index < length; index++) {
        code += CODE_LETTERS[(random[index] ?? 0) % CODE_LETTERS.length] ?? 'A';
    }
    return code;
}
/**
 * Where an upload is kept: `20261127-134800-main-K7QX`, the time (UTC) first so keys list in
 * order, then the build's branch (from `main @ 08074ec`), cleaned and cut to `branchChars`, then
 * the code. To find a log by its code, list the keys and take the one ending `-K7QX`.
 */
export function uploadKey(now, build, code, branchChars) {
    const stamp = now.toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-');
    const branch = (build.split(' @ ')[0] ?? '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, branchChars)
        .replace(/-+$/, '') || 'unknown';
    return `${stamp}-${branch}-${code}`;
}
/** A build's label, as the logs and the menu show it: `main @ 8a9b4fb`, or `dev` without one. */
export function buildLabel(branch, commit) {
    const name = branch?.trim() || 'dev';
    const sha = commit?.trim().slice(0, 7);
    return sha ? `${name} @ ${sha}` : name;
}
