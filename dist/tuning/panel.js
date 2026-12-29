/// <reference lib="dom" />
import { say } from "./dials.js";
function make(tag, className = '', text = '') {
    const el = document.createElement(tag);
    if (className)
        el.className = className;
    if (text)
        el.textContent = text;
    return el;
}
function button(className, text, press) {
    const el = make('button', className, text);
    el.type = 'button';
    el.addEventListener('click', press);
    return el;
}
/** Sliders for a tuner's dials, a page for each group of them. `mountTuning` (browser.ts) puts it up. */
export class TunePanel {
    #tuner;
    #hooks;
    #tabs;
    #pages;
    #notes = [];
    #rows = [];
    #lamp = make('i', 'qc-tune-lamp');
    #line = make('span');
    #undo;
    #reset;
    #body = make('div', 'qc-tune-dials');
    #status = '';
    #told;
    constructor(root, tuner, title, code, hooks) {
        this.#tuner = tuner;
        this.#hooks = hooks;
        const { groups } = tuner;
        const head = make('header');
        const says = make('p');
        says.setAttribute('role', 'status');
        says.append(this.#lamp, make('b', '', code), this.#line);
        const words = make('div');
        words.append(make('h2', '', title), says);
        head.append(words, button('qc-tune-load', 'Load the latest', hooks.load));
        const tabs = make('div', 'qc-tune-tabs');
        this.#tabs = groups.map(({ name }, i) => button('', name, () => {
            this.#turnTo(i);
        }));
        tabs.append(...this.#tabs);
        // One page needs no tabs.
        tabs.hidden = groups.length < 2;
        this.#pages = groups.map((group) => {
            const page = make('ul');
            const note = make('li', 'qc-tune-note');
            this.#notes.push(note);
            page.append(note, ...group.dials.map((dial) => this.#row(dial)));
            return page;
        });
        this.#body.append(...this.#pages);
        const foot = make('div', 'qc-tune-acts');
        this.#undo = button('', 'Undo', () => {
            tuner.undo('here');
        });
        this.#reset = button('', 'Reset all', () => {
            tuner.reset('here');
        });
        foot.append(this.#undo, this.#reset, button('', 'Copy', hooks.copy), ...(hooks.send ? [button('', 'Send log', hooks.send)] : []), button('qc-tune-done', 'Done', hooks.close));
        root.append(head, tabs, this.#body, foot);
        this.#turnTo(0);
    }
    /** On its way up, at whatever was turned from away if anything was. Returns what to pick first. */
    open() {
        const { groups, fresh } = this.#tuner;
        const news = groups.findIndex((g) => g.dials.some((d) => fresh.has(d.id)));
        const at = news < 0 ? this.#pages.findIndex((p) => !p.hidden) : news;
        this.#turnTo(at);
        this.draw();
        this.#rows.find((r) => fresh.has(r.dial.id))?.el.scrollIntoView({ block: 'nearest' });
        return this.#tabs[at] ?? null;
    }
    /** They've seen what came in. */
    closed() {
        this.#tuner.fresh.clear();
    }
    /** How the listening's going, in words, and how the little lamp shows it. */
    status(words, lamp) {
        this.#status = words;
        this.#lamp.dataset['is'] = lamp;
        if (this.#told === undefined)
            this.#line.textContent = words;
    }
    /** Something to say for a moment, where the status goes. */
    tell(words, s = 6) {
        clearTimeout(this.#told);
        this.#line.textContent = words;
        this.#told = setTimeout(() => {
            this.#told = undefined;
            this.#line.textContent = this.#status;
        }, s * 1000);
    }
    /** Every slider and number, as things stand. */
    draw() {
        const { groups, turned, fresh } = this.#tuner;
        for (const { dial, el, slider, shows, own } of this.#rows) {
            const now = this.#tuner.now(dial);
            const moved = dial.id in turned;
            slider.value = String(now);
            slider.setAttribute('aria-valuetext', say(dial, now));
            shows.textContent = say(dial, now);
            own.hidden = !moved;
            el.classList.toggle('turned', moved);
            el.classList.toggle('fresh', fresh.has(dial.id));
        }
        groups.forEach(({ name, dials }, i) => {
            const note = this.#notes[i];
            note.textContent = this.#hooks.note(name);
            note.hidden = note.textContent === '';
            this.#tabs[i]?.classList.toggle('turned', dials.some((d) => d.id in turned));
            this.#tabs[i]?.classList.toggle('fresh', dials.some((d) => fresh.has(d.id)));
        });
        this.#undo.disabled = !this.#tuner.canUndo;
        this.#reset.disabled = Object.keys(turned).length === 0;
    }
    #turnTo(at) {
        this.#pages.forEach((page, i) => {
            page.hidden = i !== at;
        });
        this.#tabs.forEach((tab, i) => {
            tab.setAttribute('aria-pressed', String(i === at));
        });
        this.#body.scrollTop = 0;
    }
    #row(dial) {
        const tuner = this.#tuner;
        const set = (value) => {
            tuner.set({ [dial.id]: value }, 'here');
        };
        const slider = make('input');
        slider.type = 'range';
        // The step first: with the range set, a value between two whole numbers would be rounded.
        Object.assign(slider, {
            step: String(dial.step),
            min: String(dial.min),
            max: String(dial.max),
        });
        slider.setAttribute('aria-label', dial.name);
        // How far one push of a controller's stick moves it.
        slider.dataset['by'] = String(dial.step);
        const home = (tuner.own(dial) - dial.min) / (dial.max - dial.min);
        slider.style.setProperty('--own', String(home));
        slider.addEventListener('input', () => {
            set(Number(slider.value));
        });
        const nudge = (way) => {
            const el = button('qc-tune-nudge', way > 0 ? '+' : '\u2212', () => {
                const to = tuner.now(dial) + way * dial.step;
                set(Math.min(dial.max, Math.max(dial.min, to)));
            });
            el.setAttribute('aria-label', `${dial.name} ${way > 0 ? 'up' : 'down'}`);
            // A keyboard or a controller moves the slider itself.
            el.tabIndex = -1;
            return el;
        };
        const el = make('li', 'qc-tune-dial');
        const words = make('div');
        words.append(make('b', '', dial.name), make('small', '', dial.says));
        const shows = make('output');
        const own = button('qc-tune-own', `Was ${say(dial, tuner.own(dial))}`, () => {
            set(null);
        });
        own.setAttribute('aria-label', `Put ${dial.name} back to ${say(dial, tuner.own(dial))}`);
        const value = make('div', 'qc-tune-value');
        value.append(shows, own);
        const slide = make('div', 'qc-tune-slide');
        slide.append(nudge(-1), slider, nudge(1));
        el.append(words, value, slide);
        this.#rows.push({ dial, el, slider, shows, own });
        return el;
    }
}
