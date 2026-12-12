/**
 * The playtest logger: a game logs what happened (`logger.log('care.start', { need: 'thirst' })`)
 * and a phone keeps it until someone sends it (`@qcfailed/kit/logs/browser`'s `sendLogs`). Pure:
 * no DOM, no three.js, so rules code can log and unit tests can read what was logged.
 *
 * From Empty Your Warchest (Nov 2026), where "Send logs" off a playtester's phone turned "it felt
 * slow somewhere" into the exact screen, frame times and error. Writes happen in order in the
 * background; `log` never blocks and never throws, so logging can't break a game.
 */
/** One thing that happened. */
export interface LogEvent {
    /** Order within the session (0, 1, 2…). */
    seq: number;
    /** Milliseconds since the Unix epoch, from the logger's clock. */
    t: number;
    /** Which run of the game logged it (a new one each page load). */
    session: string;
    /** What happened, as `area.what` (`save.loaded`, `care.start`, `perf.frames`). */
    type: string;
    /** The details, as plain JSON-able values. Left out when there are none. */
    data?: Readonly<Record<string, unknown>>;
}
/** Where events are stored: memory for tests, IndexedDB on a phone (`openIndexedDbSink`). */
export interface EventSink {
    append(event: LogEvent): Promise<void>;
    /** Every stored event, oldest first. */
    readAll(): Promise<LogEvent[]>;
}
/** Where the logger reads the time, so tests can hold it still. */
export interface Clock {
    /** Milliseconds since the Unix epoch. */
    now(): number;
}
export declare const systemClock: Clock;
/** Keeps events in an array: for tests, and the fallback when a phone's storage won't open. */
export declare class MemorySink implements EventSink {
    readonly events: LogEvent[];
    append(event: LogEvent): Promise<void>;
    readAll(): Promise<LogEvent[]>;
}
/** What logs: the logger, or a stand-in for it in a test. */
export interface Log {
    log(type: string, data?: Readonly<Record<string, unknown>>): void;
}
export declare class EventLogger implements Log {
    #private;
    readonly session: string;
    /**
     * `session` names this run (`crypto.randomUUID()` in a browser). `onStoreError` hears an event
     * that couldn't be stored (by default a console warning); it must not throw.
     */
    constructor(sink: EventSink, session: string, clock?: Clock, onStoreError?: (type: string, error: unknown) => void);
    log(type: string, data?: Readonly<Record<string, unknown>>): void;
    /** Calls `listener` with every event as it's logged. Returns a function that unsubscribes. */
    onLog(listener: (event: LogEvent) => void): () => void;
    /** Resolves once every event logged so far has been stored. */
    flush(): Promise<void>;
    /** Every stored event from every session this sink has, oldest first. */
    readAll(): Promise<LogEvent[]>;
}
/** A logger that keeps nothing: for code that logs, run where nobody reads it. */
export declare const noLog: Log;
