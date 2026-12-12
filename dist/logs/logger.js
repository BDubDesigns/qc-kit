/**
 * The playtest logger: a game logs what happened (`logger.log('care.start', { need: 'thirst' })`)
 * and a phone keeps it until someone sends it (`@qcfailed/kit/logs/browser`'s `sendLogs`). Pure:
 * no DOM, no three.js, so rules code can log and unit tests can read what was logged.
 *
 * From Empty Your Warchest (Nov 2026), where "Send logs" off a playtester's phone turned "it felt
 * slow somewhere" into the exact screen, frame times and error. Writes happen in order in the
 * background; `log` never blocks and never throws, so logging can't break a game.
 */
export const systemClock = { now: () => Date.now() };
/** Keeps events in an array: for tests, and the fallback when a phone's storage won't open. */
export class MemorySink {
    events = [];
    append(event) {
        this.events.push(event);
        return Promise.resolve();
    }
    readAll() {
        return Promise.resolve([...this.events]);
    }
}
export class EventLogger {
    session;
    #sink;
    #clock;
    #listeners = new Set();
    #seq = 0;
    #pending = Promise.resolve();
    /**
     * `session` names this run (`crypto.randomUUID()` in a browser). `onStoreError` hears an event
     * that couldn't be stored (by default a console warning); it must not throw.
     */
    constructor(sink, session, clock = systemClock, onStoreError = (type, error) => {
        console.warn('Could not store log event', type, error);
    }) {
        this.#sink = sink;
        this.#clock = clock;
        this.session = session;
        this.#onStoreError = onStoreError;
    }
    #onStoreError;
    log(type, data) {
        const event = { seq: this.#seq++, t: this.#clock.now(), session: this.session, type };
        if (data !== undefined)
            event.data = data;
        for (const listener of this.#listeners) {
            try {
                listener(event);
            }
            catch (error) {
                this.#onStoreError(type, error);
            }
        }
        this.#pending = this.#pending
            .then(() => this.#sink.append(event))
            .catch((error) => {
            this.#onStoreError(type, error);
        });
    }
    /** Calls `listener` with every event as it's logged. Returns a function that unsubscribes. */
    onLog(listener) {
        this.#listeners.add(listener);
        return () => this.#listeners.delete(listener);
    }
    /** Resolves once every event logged so far has been stored. */
    flush() {
        return this.#pending;
    }
    /** Every stored event from every session this sink has, oldest first. */
    async readAll() {
        await this.flush();
        return this.#sink.readAll();
    }
}
/** A logger that keeps nothing: for code that logs, run where nobody reads it. */
export const noLog = { log: () => undefined };
