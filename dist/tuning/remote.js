const isSent = (v) => {
    if (typeof v !== 'object' || v === null)
        return false;
    const { n, what, value, ago } = v;
    return (Number.isInteger(n) &&
        typeof what === 'string' &&
        (value === null || Number.isFinite(value)) &&
        typeof ago === 'number');
};
/** Asks the game's own site (`@qcfailed/kit/tuning/endpoint`). */
export function siteSource(url, code, get = fetch) {
    return async (after) => {
        try {
            const answer = await get(`${url}?${new URLSearchParams({ code, after: String(after) })}`, {
                cache: 'no-store',
                signal: AbortSignal.timeout(8000),
            });
            // A site with nowhere to keep changes says so, and one with no endpoint at all sends a page.
            if (!answer.headers.get('content-type')?.includes('json'))
                return { ok: false, why: answer.status < 500 ? 'unset' : 'offline' };
            if (answer.status === 501)
                return { ok: false, why: 'unset' };
            const { sent } = (await answer.json());
            if (!answer.ok || !Array.isArray(sent))
                return { ok: false, why: 'offline' };
            return { ok: true, sent: sent.filter(isSent) };
        }
        catch {
            return { ok: false, why: 'offline' };
        }
    };
}
/** Does what was sent, in order. Returns what it couldn't do: a dial it doesn't know, or a wild number. */
export function obey(tuner, sent, nowMs = Date.now()) {
    const refused = [];
    for (let i = 0; i < sent.length; i++) {
        const { what, value, ago } = sent[i];
        const atMs = nowMs - ago * 1000;
        if (what === 'undo')
            tuner.undo('away', atMs);
        else if (what === 'reset')
            tuner.reset('away', atMs);
        else if (what === 'back')
            tuner.back(atMs - (value ?? 0) * 60_000, 'away', atMs);
        else {
            // Dials sent in one go are turned in one go, so one undo takes them all back.
            const to = { [what]: value };
            for (let next = sent[i + 1]; next && next.ago === ago; next = sent[i + 1]) {
                if (['undo', 'reset', 'back'].includes(next.what) || next.what in to)
                    break;
                to[next.what] = next.value;
                i++;
            }
            refused.push(...tuner.set(to, 'away', atMs));
        }
    }
    return refused;
}
/**
 * Asks for changes every so often, but only while it's switched on and the page is showing. With no
 * answer it asks less and less often, so a game with nowhere to ask hardly tries.
 */
export class Listener {
    #source;
    #rules;
    #hooks;
    #page;
    #on = false;
    #waitS;
    #timer;
    /** Goes up whenever it starts over, so a late answer to an old question is dropped. */
    #turn = 0;
    #hearing = 'off';
    constructor(source, rules, hooks, page) {
        this.#source = source;
        this.#rules = rules;
        this.#hooks = hooks;
        this.#page = page;
        this.#waitS = rules.everyS;
        page.changed(() => {
            if (!this.#on)
                return;
            if (page.hidden())
                this.#hush();
            else
                void this.ask();
        });
    }
    get hearing() {
        return this.#hearing;
    }
    start() {
        if (this.#on)
            return;
        this.#on = true;
        this.#tell('asking');
        if (!this.#page.hidden())
            void this.ask();
    }
    stop() {
        this.#on = false;
        this.#hush();
        this.#tell('off');
    }
    /** Asks right now, instead of waiting for the next turn. Returns how many changes there were. */
    async ask() {
        if (!this.#on)
            return null;
        this.#hush();
        const turn = this.#turn;
        const answer = await this.#source(this.#hooks.after());
        if (turn !== this.#turn)
            return null;
        const { everyS, slowestS } = this.#rules;
        if (answer.ok)
            this.#waitS = everyS;
        else
            this.#waitS = answer.why === 'unset' ? slowestS : Math.min(slowestS, this.#waitS * 2);
        this.#timer = setTimeout(() => void this.ask(), this.#waitS * 1000);
        this.#tell(answer.ok ? 'listening' : answer.why);
        if (!answer.ok)
            return null;
        if (answer.sent.length > 0)
            this.#hooks.heard(answer.sent);
        return answer.sent.length;
    }
    #hush() {
        clearTimeout(this.#timer);
        this.#turn++;
    }
    #tell(how) {
        if (how === this.#hearing)
            return;
        this.#hearing = how;
        this.#hooks.hearing(how);
    }
}
