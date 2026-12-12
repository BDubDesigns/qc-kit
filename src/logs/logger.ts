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

export const systemClock: Clock = { now: () => Date.now() };

/** Keeps events in an array: for tests, and the fallback when a phone's storage won't open. */
export class MemorySink implements EventSink {
  readonly events: LogEvent[] = [];

  append(event: LogEvent): Promise<void> {
    this.events.push(event);
    return Promise.resolve();
  }

  readAll(): Promise<LogEvent[]> {
    return Promise.resolve([...this.events]);
  }
}

/** What logs: the logger, or a stand-in for it in a test. */
export interface Log {
  log(type: string, data?: Readonly<Record<string, unknown>>): void;
}

export class EventLogger implements Log {
  readonly session: string;
  readonly #sink: EventSink;
  readonly #clock: Clock;
  readonly #listeners = new Set<(event: LogEvent) => void>();
  #seq = 0;
  #pending: Promise<void> = Promise.resolve();

  /**
   * `session` names this run (`crypto.randomUUID()` in a browser). `onStoreError` hears an event
   * that couldn't be stored (by default a console warning); it must not throw.
   */
  constructor(
    sink: EventSink,
    session: string,
    clock: Clock = systemClock,
    onStoreError: (type: string, error: unknown) => void = (type, error) => {
      console.warn('Could not store log event', type, error);
    },
  ) {
    this.#sink = sink;
    this.#clock = clock;
    this.session = session;
    this.#onStoreError = onStoreError;
  }

  readonly #onStoreError: (type: string, error: unknown) => void;

  log(type: string, data?: Readonly<Record<string, unknown>>): void {
    const event: LogEvent = { seq: this.#seq++, t: this.#clock.now(), session: this.session, type };
    if (data !== undefined) event.data = data;
    for (const listener of this.#listeners) {
      try {
        listener(event);
      } catch (error) {
        this.#onStoreError(type, error);
      }
    }
    this.#pending = this.#pending
      .then(() => this.#sink.append(event))
      .catch((error: unknown) => {
        this.#onStoreError(type, error);
      });
  }

  /** Calls `listener` with every event as it's logged. Returns a function that unsubscribes. */
  onLog(listener: (event: LogEvent) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /** Resolves once every event logged so far has been stored. */
  flush(): Promise<void> {
    return this.#pending;
  }

  /** Every stored event from every session this sink has, oldest first. */
  async readAll(): Promise<LogEvent[]> {
    await this.flush();
    return this.#sink.readAll();
  }
}

/** A logger that keeps nothing: for code that logs, run where nobody reads it. */
export const noLog: Log = { log: () => undefined };
