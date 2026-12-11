/// <reference lib="dom" />
/**
 * The phone's back (Android's back gesture or button, iPhone Safari's edge swipe) as a pause, not
 * a way out: a small child's thumb near the screen's edge while dragging finds it by accident, so
 * it must lose nothing. Once armed, the first back stays on the page and calls `onBack`; a second
 * back (before it's armed again) leaves the page as back always does: the grown-ups' way out.
 *
 * Arming adds one history entry for back to take away. Chrome skips over entries a page adds
 * without a tap (so back would leave at once), so `arm` must be called from inside a tap's handler:
 * the guard arms itself on the first tap (pointerup, click or key: the ones that count as a tap;
 * a touch's pointerdown doesn't), and the page arms it again from the tap that plays on. It never
 * re-adds the entry by itself when back takes it away: that's what lets a second back leave.
 *
 * From Unicorn Ranch (Dec 2026), where a five-year-old's thumb kept leaving the game mid-drag.
 * Tested in tests/backGuard.test.ts against a stand-in history; a game's own e2e test should press
 * back on a real phone viewport too (Unicorn Ranch's e2e/back.spec.ts).
 */
export class BackGuard {
    #onBack;
    #history;
    /** Whether its entry is on the history now, for back to take away. */
    #armed = false;
    static #tapEvents = ['pointerup', 'click', 'keydown'];
    constructor(onBack, target = window) {
        this.#onBack = onBack;
        this.#history = target.history;
        // Reloaded on its own entry (armed before the reload): it's there already, over the page's.
        this.#armed = isEntry(this.#history.state);
        target.addEventListener('popstate', () => {
            if (!this.#armed)
                return;
            this.#armed = false;
            this.#onBack();
        });
        // The first tap arms it, once (never again by itself: a key pressed while paused mustn't).
        const firstTap = () => {
            for (const type of BackGuard.#tapEvents) {
                target.removeEventListener(type, firstTap, { capture: true });
            }
            this.arm();
        };
        for (const type of BackGuard.#tapEvents) {
            target.addEventListener(type, firstTap, { capture: true });
        }
    }
    /** Whether back would pause now (its entry's on the history), rather than leave. */
    get armed() {
        return this.#armed;
    }
    /** Adds its entry, if it isn't there already. Call it from inside a tap's handler. */
    arm() {
        if (this.#armed)
            return;
        this.#armed = true;
        // The same address: only a marker for back to take away.
        this.#history.pushState({ backGuard: true }, '');
    }
}
/** Whether a history entry's state is the guard's own. */
function isEntry(state) {
    return typeof state === 'object' && state !== null && 'backGuard' in state;
}
