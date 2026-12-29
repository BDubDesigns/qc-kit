/// <reference lib="dom" />
/**
 * tuning on the screen: a sign that it's on with this device's code, the panel of sliders, and a note
 * of each change that comes in from away. It keeps its own place on the device, so a reload carries on
 * where it was. All it knows of the game is its data and its log.
 */
import type { Log } from '../logs/logger.ts';
import { CODE, CODE_WORDS, say, type TuningRules } from './dials.ts';
import { TunePanel } from './panel.ts';
import {
  type Hearing,
  Listener,
  obey,
  type Sent,
  siteSource,
  type Source,
  type Watched,
} from './remote.ts';
import { tuningCss } from './style.ts';
import { type Hand, type How, type Move, Tuner } from './tuner.ts';

export { tuningCss } from './style.ts';

export interface TuningOptions {
  /** Where the sign, the note and the panel go (usually `document.body`). */
  root: HTMLElement;
  /** The game's validated data. The dials are written straight into it, so the game must read it live. */
  data: object;
  rules: TuningRules;
  /** The playtest log: every change goes in it, and how things were set. */
  logger: Log;
  /** Where this device keeps its code and its changes. One for each game on a site. */
  storageKey: string;
  /** A line under a page's tabs, worked out from how it's tuned now. '' for none. */
  note?: (group: string) => string;
  /** Sends the playtest log and says how that went. With it, the panel has a Send log button. */
  send?: () => Promise<string>;
  /** Called as the panel opens and closes (to stop the game taking the same touches, say). */
  onOpen?: () => void;
  onClose?: () => void;
  /** Adds the kit's stylesheet once (default true). False when the game styles it all itself. */
  style?: boolean;
  /** Where changes from away come from. Default: the game's own site, at `rules.url`. */
  source?: (code: string) => Source;
}

const STYLE_ID = 'qc-tune-style';

const SAYS: Record<Hearing, string> = {
  off: 'Off',
  asking: 'Connecting',
  listening: 'Listening for changes',
  unset: 'Not connected yet. The sliders still work',
  offline: 'No answer. Still trying',
};

const DID: Record<Exclude<How, 'set'>, string> = {
  undo: 'Undone',
  back: 'Gone back',
  reset: 'All back to normal',
};

const thisPage: Watched = {
  hidden: () => document.hidden,
  changed: (tell) => {
    document.addEventListener('visibilitychange', tell);
  },
};

/** What's kept on this device. */
interface Kept {
  on: boolean;
  /** What it goes by, the last change from away it had, and every change so far. */
  code: string;
  after: number;
  line: unknown;
}

function kept(key: string, words: readonly string[]): Kept {
  let old: Partial<Record<keyof Kept, unknown>> = {};
  try {
    old = (JSON.parse(localStorage.getItem(key) ?? '{}') ?? {}) as typeof old;
  } catch {
    // No storage here, or it's garbled. It gets a new code.
  }
  const { code, after, line } = old;
  if (typeof code === 'string' && CODE.test(code) && Number.isSafeInteger(after))
    return { on: old.on === true, code, after: after as number, line };
  const word = words[Math.floor(Math.random() * words.length)] ?? 'moose';
  const number = 10 + Math.floor(Math.random() * 90);
  return { on: false, code: `${word}-${String(number)}`, after: 0, line: null };
}

/** Live tuning for one game, off until somebody switches it on. */
export class Tuning {
  /** This device's code as it's said (Moose 42), and as it's sent to (moose-42). */
  readonly name: string;
  readonly code: string;
  /** On the screen while it's on. A press brings the panel up. */
  readonly sign = document.createElement('button');
  readonly news = document.createElement('p');
  readonly panel = document.createElement('section');
  readonly #options: TuningOptions;
  readonly #kept: Kept;
  readonly #tuner: Tuner;
  readonly #listener: Listener;
  readonly #sliders: TunePanel;
  readonly #lamp = document.createElement('i');
  /** What there is to say about the changes that came in together. */
  #saying: string[] = [];
  #newsOff: ReturnType<typeof setTimeout> | undefined;

  constructor(options: TuningOptions) {
    const { root, data, rules } = options;
    this.#options = options;
    if (options.style !== false && !document.getElementById(STYLE_ID)) {
      const style = document.createElement('style');
      style.id = STYLE_ID;
      style.textContent = tuningCss;
      document.head.append(style);
    }
    this.#kept = kept(options.storageKey, rules.words ?? CODE_WORDS);
    const { code } = this.#kept;
    this.code = code;
    this.name = code.charAt(0).toUpperCase() + code.slice(1).replace('-', ' ');
    this.#tuner = new Tuner(data, rules.groups, rules.keep, this.#kept.line);
    this.#tuner.onChange = (moves, how, by) => {
      this.#changed(moves, how, by);
    };

    this.#lamp.className = 'qc-tune-lamp';
    this.sign.className = 'qc-tune-sign';
    this.sign.type = 'button';
    this.sign.hidden = true;
    this.sign.setAttribute('aria-label', `Tuning, ${this.name}`);
    this.sign.append(this.#lamp, this.name);
    this.sign.addEventListener('click', () => {
      this.open();
    });
    this.news.className = 'qc-tune-news';
    this.news.setAttribute('role', 'status');
    this.news.addEventListener('click', () => {
      this.#hush();
    });
    this.panel.className = 'qc-tune-panel';
    this.panel.hidden = true;
    this.panel.setAttribute('role', 'dialog');
    this.panel.setAttribute('aria-label', rules.title);
    this.#sliders = new TunePanel(this.panel, this.#tuner, rules.title, this.name, {
      note: options.note ?? (() => ''),
      load: () => {
        void this.load();
      },
      copy: () => {
        void this.#copy();
      },
      send: options.send && (() => void this.#send()),
      close: () => {
        this.close();
      },
    });
    root.append(this.sign, this.news, this.panel);

    const source = options.source ?? ((c: string) => siteSource(rules.url, c));
    this.#listener = new Listener(
      source(code),
      rules,
      {
        after: () => this.#kept.after,
        heard: (sent) => {
          this.#heard(sent);
        },
        hearing: (how) => {
          this.#hearing(how);
        },
      },
      thisPage,
    );
    this.#hearing('off');
    if (this.#kept.on) this.#turn(true);
  }

  get on(): boolean {
    return this.#tuner.on;
  }

  /** Off, the game's just as it shipped and nothing's asked of anybody. It's remembered either way. */
  set on(on: boolean) {
    if (on === this.#tuner.on) return;
    this.#kept.on = on;
    this.#turn(on);
    this.#keep();
  }

  get isOpen(): boolean {
    return !this.panel.hidden;
  }

  /** Brings the sliders up, while it's on. Returns what a controller should have picked. */
  open(): HTMLElement | null {
    if (!this.on || this.isOpen) return null;
    this.#hush();
    this.panel.hidden = false;
    this.sign.hidden = true;
    this.#options.onOpen?.();
    return this.#sliders.open();
  }

  close(): void {
    if (!this.isOpen) return;
    this.panel.hidden = true;
    this.sign.hidden = !this.on;
    this.#sliders.closed();
    this.#options.onClose?.();
  }

  /** Asks for the newest right now, and says what came. For a button, a key or a controller. */
  async load(): Promise<void> {
    if (!this.on) return;
    this.#sliders.tell('Asking\u2026', 10);
    const n = await this.#listener.ask();
    const { hearing } = this.#listener;
    let how = '';
    if (n === 0) how = 'You have the latest';
    else if (n !== null) how = `${String(n)} new ${n === 1 ? 'change' : 'changes'} loaded`;
    else if (hearing === 'unset' || hearing === 'offline') how = SAYS[hearing];
    if (!how) return;
    this.#sliders.tell(how);
    // Changes say so for themselves.
    if (!n) this.#say([how]);
  }

  /** Logs how it's all set, at the start of a round or a drive, say, so the log explains what follows. */
  logNow(): void {
    if (this.on) this.#options.logger.log('tune.now', this.#set());
  }

  #turn(on: boolean): void {
    this.#tuner.on = on;
    this.#options.logger.log(on ? 'tune.on' : 'tune.off', { code: this.code, ...this.#set() });
    if (on) {
      this.sign.hidden = this.isOpen;
      this.#listener.start();
    } else {
      this.close();
      this.sign.hidden = true;
      this.#listener.stop();
      this.#hush();
    }
    this.#sliders.draw();
  }

  #set(): Record<string, unknown> {
    return { turned: { ...this.#tuner.turned } };
  }

  #heard(sent: Sent[]): void {
    this.#saying = [];
    const refused = obey(this.#tuner, sent);
    this.#kept.after = Math.max(this.#kept.after, ...sent.map((s) => s.n));
    this.#keep();
    if (refused.length > 0) {
      this.#options.logger.log('tune.refused', { dials: refused.map((r) => r.slice(0, 40)) });
      this.#saying.push(`${String(refused.length)} it couldn't use`);
    }
    const more = this.#saying.length - 4;
    this.#say(more > 0 ? [...this.#saying.slice(0, 4), `And ${String(more)} more`] : this.#saying);
  }

  #changed(moves: readonly Move[], how: How, by: Hand): void {
    this.#keep();
    this.#sliders.draw();
    this.#options.logger.log('tune.change', {
      by,
      how,
      moves: Object.fromEntries(moves.map(({ dial, from, to }) => [dial.id, [from, to]])),
    });
    if (by === 'here') return;
    if (how !== 'set') this.#saying.push(DID[how]);
    for (const { dial, from, to } of moves)
      this.#saying.push(`${dial.name}: ${say(dial, to)}, was ${say(dial, from)}`);
  }

  #hearing(how: Hearing): void {
    this.#lamp.dataset['is'] = how;
    // Test hook, for the game's e2e.
    document.body.dataset['tuning'] = how;
    this.#sliders.status(SAYS[how], how);
  }

  #say(lines: readonly string[]): void {
    if (lines.length === 0) return;
    this.news.replaceChildren(
      ...lines.map((line) => {
        const el = document.createElement('span');
        el.textContent = line;
        return el;
      }),
    );
    this.news.classList.add('on');
    clearTimeout(this.#newsOff);
    this.#newsOff = setTimeout(() => {
      this.#hush();
    }, this.#options.rules.newsS * 1000);
  }

  #hush(): void {
    clearTimeout(this.#newsOff);
    this.news.classList.remove('on');
  }

  async #copy(): Promise<void> {
    const words = this.#tuner.words();
    if (!words) {
      this.#sliders.tell('Nothing has been changed yet');
      return;
    }
    try {
      await navigator.clipboard.writeText(`${this.#options.rules.title}, ${this.name}\n${words}`);
      this.#sliders.tell('Copied. Paste it to Claude to keep these');
    } catch {
      this.#sliders.tell("Couldn't copy here");
    }
  }

  async #send(): Promise<void> {
    this.#sliders.tell('Sending\u2026', 60);
    const how = await this.#options.send?.();
    this.#sliders.tell(how ?? '', 60);
  }

  #keep(): void {
    try {
      const { line } = this.#tuner;
      localStorage.setItem(this.#options.storageKey, JSON.stringify({ ...this.#kept, line }));
    } catch {
      // Private browsing: it lasts until the page closes.
    }
  }
}

/** Puts live tuning on the page. It's off, and out of sight, until `on` is set (then remembered). */
export const mountTuning = (options: TuningOptions): Tuning => new Tuning(options);
