/// <reference lib="dom" />
/**
 * logs in the browser: where a phone keeps its log (IndexedDB), the errors it logs by itself,
 * sending the log home (`/api/logs`), and saving it as a file. The pure half is
 * `@qcfailed/kit/logs`.
 */
import { EventLogger, MemorySink, type EventSink, type Log, type LogEvent } from './logger.ts';
import { byteLength, fitExport, type UploadRules } from './upload.ts';

const STORE = 'events';

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => {
      resolve(req.result);
    };
    req.onerror = () => {
      reject(req.error ?? new Error('IndexedDB request failed'));
    };
  });
}

/**
 * Keeps log events on the device in IndexedDB (far more room than localStorage), across page
 * loads, so one Send covers yesterday's play too. On opening it deletes the oldest events past
 * `keepEvents`, so a phone played for weeks doesn't fill up.
 */
export async function openIndexedDbSink(dbName: string, keepEvents: number): Promise<EventSink> {
  const open = indexedDB.open(dbName, 1);
  open.onupgradeneeded = () => {
    open.result.createObjectStore(STORE, { autoIncrement: true });
  };
  const db = await request(open);
  const store = (mode: IDBTransactionMode) => db.transaction(STORE, mode).objectStore(STORE);
  const count = await request(store('readonly').count());
  if (count > keepEvents) {
    // Keys count up, so the oldest are first: delete up to the first one kept.
    const keys = await request(store('readonly').getAllKeys(null, count - keepEvents));
    const last = keys[keys.length - 1];
    if (last !== undefined) await request(store('readwrite').delete(IDBKeyRange.upperBound(last)));
  }
  return {
    async append(event: LogEvent) {
      await request(store('readwrite').add(event));
    },
    async readAll() {
      return (await request(store('readonly').getAll())) as LogEvent[];
    },
  };
}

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
export async function startLogger(options: StartOptions): Promise<EventLogger> {
  let sink: EventSink;
  let fallback: string | undefined;
  try {
    sink = await openIndexedDbSink(options.dbName, options.keepEvents);
  } catch (error) {
    sink = new MemorySink();
    fallback = String(error);
  }
  const logger = new EventLogger(sink, crypto.randomUUID());
  logger.log('session.start', {
    build: options.build,
    userAgent: navigator.userAgent,
    viewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio },
    ...options.start,
  });
  if (fallback !== undefined) logger.log('logger.memoryFallback', { error: fallback });
  watchForErrors(logger, options.screen);
  return logger;
}

/** An error as plain values: its message and stack. */
export function described(error: unknown): { message: string; stack: string } {
  if (error instanceof Error) return { message: error.message, stack: error.stack ?? '' };
  return { message: String(error), stack: '' };
}

/**
 * Logs JS errors (`app.error`), failed promises nobody caught (`app.rejection`) and files that
 * didn't load (`app.loadError`), with the screen they happened on. Returns a function that stops.
 */
export function watchForErrors(logger: Log, screen: () => string = () => ''): () => void {
  const onError = (event: Event): void => {
    if (event instanceof ErrorEvent) {
      logger.log('app.error', {
        ...described(event.error ?? event.message),
        message: event.message,
        source: `${event.filename}:${String(event.lineno)}:${String(event.colno)}`,
        screen: screen(),
      });
      return;
    }
    // A file that didn't load: the error is on its element, caught here on the way down.
    const target = event.target;
    if (target instanceof HTMLElement) {
      logger.log('app.loadError', {
        element: target.tagName.toLowerCase(),
        source: target.getAttribute('src') ?? target.getAttribute('href') ?? '',
        screen: screen(),
      });
    }
  };
  const onRejection = (event: PromiseRejectionEvent): void => {
    logger.log('app.rejection', { ...described(event.reason), screen: screen() });
  };
  window.addEventListener('error', onError, true);
  window.addEventListener('unhandledrejection', onRejection);
  return () => {
    window.removeEventListener('error', onError, true);
    window.removeEventListener('unhandledrejection', onRejection);
  };
}

export type SendResult =
  | { ok: true; code: string; bytes: number; dropped: number }
  | { ok: false; error: string; bytes: number; dropped: number };

/**
 * Posts `events` as a log export to `endpoint` (default `/api/logs`), leaving out the oldest if
 * they'd go over `rules.maxBytes`. Never throws: a failure comes back as `{ ok: false, error }`,
 * in words to show on the phone.
 */
export async function sendLogs(
  events: readonly LogEvent[],
  build: string,
  rules: Pick<UploadRules, 'maxBytes'>,
  endpoint = '/api/logs',
): Promise<SendResult> {
  const { json, bytes, dropped } = fitExport(events, build, new Date(), rules.maxBytes);
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: json,
    });
    const answer = (await response.json().catch(() => ({}))) as { code?: unknown; error?: unknown };
    if (response.ok && typeof answer.code === 'string') {
      return { ok: true, code: answer.code, bytes, dropped };
    }
    const why = typeof answer.error === 'string' ? `: ${answer.error}` : '';
    return { ok: false, error: `the server said ${String(response.status)}${why}`, bytes, dropped };
  } catch (error) {
    return { ok: false, error: `no connection (${String(error)})`, bytes, dropped };
  }
}

/**
 * The log as a file, `<prefix>-20261211-1342.json.txt`: JSON, named .txt because Chrome on Android
 * won't share .json files (they're not on its Web Share list) but will share plain text.
 */
export function logFile(events: readonly LogEvent[], build: string, prefix: string): File {
  const now = new Date();
  const stamp = now.toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-');
  const body = JSON.stringify({ exportedAt: now.toISOString(), build, events }, null, 2);
  return new File([body], `${prefix}-${stamp}.json.txt`, { type: 'text/plain' });
}

export type SaveResult = 'shared' | 'downloaded' | 'cancelled';

/**
 * Saves a file off the phone: its share sheet where there is one (Save to Files, Drive, a
 * message), otherwise the browser's download. Must be called straight from a tap: phones only
 * share right after one.
 */
export async function saveFile(file: File): Promise<SaveResult> {
  if ('canShare' in navigator && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: file.name });
      return 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
      // Anything else (no permission, a broken share target): download it instead.
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 10_000);
  return 'downloaded';
}

/** Megabytes, to one place, for showing a log's size. */
export const megabytes = (bytes: number): string => (bytes / (1024 * 1024)).toFixed(1);

export { byteLength };
