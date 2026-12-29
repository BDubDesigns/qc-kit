import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type Answer,
  CODE_WORDS,
  dialProblems,
  type DialGroup,
  Listener,
  type Move,
  obey,
  readAt,
  type Sent,
  siteSource,
  tidy,
  Tuner,
  tuningProblems,
} from '../src/tuning/index.ts';
import { type Database, TUNING_TABLE, tuningEndpoint } from '../src/tuning/endpoint.ts';

/** A little car, standing in for a game's data. */
const car = () => ({
  drive: { topMps: 21.5, twist: 0.7, paint: 0x7d2f2a, steer: { perS: 5.5 } },
  look: { fov: 60 },
});
const MPH = 2.23694;
const SPEED = 'drive.steer.perS';
const TOP = 'drive.topMps';
const MIN = 60_000;
const dial = { says: '', unit: '', times: 1 };
const groups: readonly DialGroup[] = [
  {
    name: 'Speed',
    dials: [
      { ...dial, id: TOP, name: 'Top speed', unit: ' mph', times: MPH, min: 10, max: 100, step: 1 },
    ],
  },
  {
    name: 'Steering',
    dials: [
      {
        ...dial,
        id: SPEED,
        name: 'Steering speed',
        unit: '\u00b0/s',
        times: 180 / Math.PI,
        min: 60,
        max: 900,
        step: 5,
      },
      { ...dial, id: 'drive.twist', name: 'Swing weight', min: 0.2, max: 4, step: 0.1 },
    ],
  },
];

const fresh = (): { data: ReturnType<typeof car>; tuner: Tuner; moves: Move[][] } => {
  const data = car();
  const tuner = new Tuner(data, groups, 150);
  tuner.on = true;
  const moves: Move[][] = [];
  tuner.onChange = (m) => moves.push([...m]);
  return { data, tuner, moves };
};

describe('the dials', () => {
  it('says what is wrong with a list', () => {
    const data = car();
    const dial = groups[1]?.dials[0];
    if (!dial) throw new Error('No dials');
    const says = (change: object): string[] =>
      dialProblems(data, [{ name: 'x', dials: [{ ...dial, ...change }] }]);
    expect(says({})).toEqual([]);
    expect(says({ id: 'drive.nothing' })).toEqual(['drive.nothing is not a number in the data']);
    expect(says({ id: 'drive.steer' })).toEqual(['drive.steer is not a number in the data']);
    expect(says({ max: 100 })[0]).toMatch(/outside its own range/);
    expect(says({ max: 60 })).toEqual(['drive.steer.perS has nowhere to turn']);
    expect(dialProblems(data, [{ name: 'x', dials: [dial, dial] }])).toHaveLength(1);
    expect(tuningProblems(data, { groups })).toEqual([]);
    const odd = { groups: [{ name: 'Empty', dials: [] }], words: ['Moose', 'otter'] };
    expect(tuningProblems(data, odd)).toEqual(['Empty has no dials', `"Moose" can't start a code`]);
  });

  it('keeps as many places as its steps have', () => {
    expect(tidy({ step: 5 }, 315.13)).toBe(315);
    expect(tidy({ step: 0.05 }, 0.30000000000000004)).toBe(0.3);
    expect(tidy({ step: 1 }, -0.2)).toBe(0);
  });
});

describe('turning them', () => {
  it('reads a number wherever it is', () => {
    expect(readAt(car(), SPEED)).toBe(5.5);
    expect(readAt(car(), 'drive.steer.nothing.here')).toBeUndefined();
  });

  it("changes the data the game's reading, in the units on the screen", () => {
    const { data, tuner } = fresh();
    tuner.set({ [TOP]: 60 }, 'here');
    expect(data.drive.topMps * 2.23694).toBeCloseTo(60, 6);
    tuner.set({ [TOP]: null }, 'here');
    expect(data.drive).toEqual(car().drive);
  });

  it('is just as it shipped while it is off, and as it was left once it is on again', () => {
    const { data, tuner } = fresh();
    tuner.set({ [TOP]: 60 }, 'here');
    tuner.on = false;
    expect(data.drive).toEqual(car().drive);
    tuner.on = true;
    expect(data.drive.topMps * 2.23694).toBeCloseTo(60, 6);
  });

  it("leaves out what it doesn't know and what's out of range", () => {
    const { data, tuner, moves } = fresh();
    const bad = {
      [TOP]: 6000,
      'drive.paint': 5,
      'look.fov': 5,
      __proto__x: 1,
      [SPEED]: Number.NaN,
      'drive.twist': 3,
    };
    expect(tuner.set(bad, 'away')).toEqual([TOP, 'drive.paint', 'look.fov', '__proto__x', SPEED]);
    expect(moves.map((m) => m.map(({ dial }) => dial.id))).toEqual([['drive.twist']]);
    expect(data.drive.topMps).toBe(car().drive.topMps);
    expect([...tuner.fresh]).toEqual(['drive.twist']);
  });

  it('takes a drag back in one go, and never the change before it', () => {
    const { tuner } = fresh();
    const dial = tuner.dial(TOP);
    if (!dial) throw new Error('No dial');
    tuner.set({ [SPEED]: 500 }, 'away', 1000);
    // The first touch of a slider can be right where it already is.
    [48, 45, 50, 60].forEach((v, i) => {
      tuner.set({ [TOP]: v }, 'here', 1100 + i * 50);
    });
    expect(tuner.line).toHaveLength(3);
    tuner.undo('here', 3000);
    expect(tuner.turned).toEqual({ [SPEED]: 500 });
    tuner.undo('here', 3100);
    expect(tuner.turned).toEqual({});
    expect(tuner.canUndo).toBe(false);
    expect(tuner.now(dial)).toBe(48);
  });

  it('goes back to how it was at some time, and that can be undone', () => {
    const { tuner } = fresh();
    tuner.set({ [TOP]: 60 }, 'away', 10 * MIN);
    tuner.set({ [TOP]: 50 }, 'here', 14 * MIN);
    tuner.undo('here', 15 * MIN);
    tuner.set({ [TOP]: 40 }, 'away', 16 * MIN);
    tuner.back(14.5 * MIN, 'away', 19 * MIN);
    expect(tuner.turned).toEqual({ [TOP]: 50 });
    tuner.undo('away', 20 * MIN);
    expect(tuner.turned).toEqual({ [TOP]: 40 });
    tuner.back(0, 'away', 21 * MIN);
    expect(tuner.turned).toEqual({});
    tuner.reset('away', 22 * MIN);
    expect(tuner.line.at(-1)?.atMs).toBe(21 * MIN);
  });

  it('carries on from last time, without anything that no longer fits', () => {
    const { tuner } = fresh();
    tuner.set({ [TOP]: 60 }, 'here', 1);
    tuner.set({ [SPEED]: 500 }, 'here', 2);
    const line = JSON.parse(JSON.stringify(tuner.line)) as { turned: Record<string, number> }[];
    Object.assign(line[2]?.turned ?? {}, { 'drive.gone': 4, 'drive.twist': 900 });
    const next = new Tuner(car(), groups, 150, line);
    expect(next.turned).toEqual({ [TOP]: 60, [SPEED]: 500 });
    next.undo('here');
    expect(next.turned).toEqual({ [TOP]: 60 });
    for (const junk of [null, 'x', [], [null, 3], [{ n: 'a' }]])
      expect(new Tuner(car(), groups, 150, junk).turned).toEqual({});
  });

  it('only remembers so much, and still undoes what it does remember', () => {
    const data = car();
    const tuner = new Tuner(data, groups, 4);
    for (let i = 0; i < 10; i++) tuner.set({ [TOP]: 50 + i }, 'away', i);
    expect(tuner.line).toHaveLength(4);
    for (let i = 0; i < 9; i++) if (tuner.canUndo) tuner.undo('here', 20 + i);
    expect(tuner.canUndo).toBe(false);
  });

  it('writes out what changed, ready for the data', () => {
    const { tuner } = fresh();
    tuner.set({ [SPEED]: 400 }, 'here');
    expect(tuner.words()).toBe(
      'Steering speed: 315\u00b0/s to 400\u00b0/s (drive.steer.perS: 5.5 to 6.981)',
    );
  });
});

/** The site with a real database behind it, standing in for Cloudflare's. */
class Site {
  readonly db = new DatabaseSync(':memory:');
  bound = true;
  asked = 0;
  readonly #run = tuningEndpoint('snow-day');

  constructor() {
    this.db.exec(TUNING_TABLE);
  }

  readonly fetch = async (url: RequestInfo | URL): Promise<Response> => {
    this.asked++;
    const TUNING: Database = {
      prepare: (sql) => ({
        bind: (...values) => ({
          all: () => Promise.resolve({ results: this.db.prepare(sql).all(...values) }),
        }),
      }),
    };
    const request = new Request(new URL(url as string, 'https://game.test/'));
    return this.#run({ request, env: this.bound ? { TUNING } : {} });
  };

  /** What Claude runs, as the README has it. */
  send(what: string, value: number | null = null, game = 'snow-day', code = 'moose-42'): void {
    this.db
      .prepare('INSERT INTO tuning (game,code,what,value) VALUES (?,?,?,?)')
      .run(game, code, what, value);
  }
}

describe('changes from away', () => {
  it('are kept in the table the README has', () => {
    // It's inside a numbered step there, so it's indented.
    expect(readFileSync('README.md', 'utf8').replace(/^ {3}/gm, '')).toContain(TUNING_TABLE);
  });

  it('go to a code the endpoint takes, whichever word it starts with', async () => {
    const site = new Site();
    for (const word of CODE_WORDS)
      expect(await siteSource('/api/tuning', `${word}-10`, site.fetch)(0), word).toEqual({
        ok: true,
        sent: [],
      });
  });

  it('only ever come from the site to the device they are for', async () => {
    const site = new Site();
    const ask = siteSource('/api/tuning', 'moose-42', site.fetch);
    expect(await ask(0)).toEqual({ ok: true, sent: [] });
    site.send(TOP, 60);
    site.send(TOP, 70, 'snow-day', 'otter-11');
    site.send(TOP, 80, 'other-game');
    site.send(SPEED);
    const answer = (await ask(0)) as { sent: Sent[] };
    expect(answer.sent.map(({ n, what, value }) => [n, what, value])).toEqual([
      [1, TOP, 60],
      [4, SPEED, null],
    ]);
    expect(await ask(4)).toEqual({ ok: true, sent: [] });
  });

  it('takes nothing but a code and a number, and nothing but a look', async () => {
    const run = tuningEndpoint('snow-day');
    const status = async (query: string, init?: RequestInit): Promise<number> =>
      (await run({ request: new Request(`https://game.test/api/tuning${query}`, init), env: {} }))
        .status;
    expect(await status('?code=moose-42&after=0')).toBe(501);
    expect(await status('?code=moose-42&after=0', { method: 'POST' })).toBe(405);
    for (const bad of ['', '?code=moose', "?code=moose-42'--", '?code=moose-42&after=-1'])
      expect(await status(bad), bad).toBe(400);
  });

  it('says when there is nowhere to ask, and when there is no answer', async () => {
    const ask = (get: () => Promise<Response>): Promise<Answer> =>
      siteSource('/api/tuning', 'moose-42', get)(0);
    const site = new Site();
    site.bound = false;
    expect(await siteSource('/api/tuning', 'moose-42', site.fetch)(0)).toEqual({
      ok: false,
      why: 'unset',
    });
    // A site with no endpoint answers with its page.
    const page = new Response('<html>', { headers: { 'content-type': 'text/html' } });
    expect(await ask(() => Promise.resolve(page))).toEqual({ ok: false, why: 'unset' });
    expect(await ask(() => Promise.reject(new Error('no signal')))).toEqual({
      ok: false,
      why: 'offline',
    });
    const odd = Response.json({ sent: [{ n: 1, what: 5 }, { n: 2 }, null] });
    expect(await ask(() => Promise.resolve(odd))).toEqual({ ok: true, sent: [] });
  });

  it('are done in order, and those sent together are undone together', () => {
    const { tuner } = fresh();
    const now = 100 * MIN;
    const sent = (...all: [string, number | null, number][]): Sent[] =>
      all.map(([what, value, ago], i) => ({ n: i + 1, what, value, ago }));
    expect(
      obey(tuner, sent([TOP, 60, 600], [SPEED, 500, 600], [TOP, 50, 60], ['nope', 1, 60]), now),
    ).toEqual(['nope']);
    expect(tuner.turned).toEqual({ [TOP]: 50, [SPEED]: 500 });
    obey(tuner, sent(['undo', null, 2]), now);
    expect(tuner.turned).toEqual({ [TOP]: 60, [SPEED]: 500 });
    obey(tuner, sent(['undo', null, 1]), now);
    expect(tuner.turned).toEqual({});
    obey(tuner, sent(['back', 5, 0]), now);
    expect(tuner.turned).toEqual({ [TOP]: 60, [SPEED]: 500 });
    obey(tuner, sent(['reset', null, 0]), now);
    expect(tuner.turned).toEqual({});
  });
});

describe('listening', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  const rules = { everyS: 5, slowestS: 60 };

  const listen = (
    site: Site,
  ): { listener: Listener; heard: Sent[]; page: { hide: (hidden: boolean) => void } } => {
    const heard: Sent[] = [];
    let hidden = false;
    let tell = (): void => undefined;
    const listener = new Listener(
      siteSource('/api/tuning', 'moose-42', site.fetch),
      rules,
      {
        after: () => heard.at(-1)?.n ?? 0,
        heard: (sent) => heard.push(...sent),
        hearing: () => undefined,
      },
      {
        hidden: () => hidden,
        changed: (t) => {
          tell = t;
        },
      },
    );
    const hide = (now: boolean): void => {
      hidden = now;
      tell();
    };
    return { listener, heard, page: { hide } };
  };

  it('has a change within five seconds, once, and asks for nothing while it is off', async () => {
    const site = new Site();
    const { listener, heard } = listen(site);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(site.asked).toBe(0);
    listener.start();
    await vi.advanceTimersByTimeAsync(100);
    expect(listener.hearing).toBe('listening');
    site.send(TOP, 60);
    await vi.advanceTimersByTimeAsync(5000);
    expect(heard.map((s) => s.value)).toEqual([60]);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(heard).toHaveLength(1);
    listener.stop();
    const { asked } = site;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(site.asked).toBe(asked);
    expect(await listener.ask()).toBeNull();
  });

  it('asks right away when told to, and then waits its five seconds again', async () => {
    const site = new Site();
    const { listener } = listen(site);
    listener.start();
    await vi.advanceTimersByTimeAsync(4000);
    site.send(TOP, 60);
    expect(await listener.ask()).toBe(1);
    expect(site.asked).toBe(2);
    await vi.advanceTimersByTimeAsync(4900);
    expect(site.asked).toBe(2);
    await vi.advanceTimersByTimeAsync(200);
    expect(site.asked).toBe(3);
  });

  it('stops while the page is out of sight, and asks as soon as it is back', async () => {
    const site = new Site();
    const { listener, page } = listen(site);
    listener.start();
    await vi.advanceTimersByTimeAsync(100);
    page.hide(true);
    await vi.advanceTimersByTimeAsync(600_000);
    expect(site.asked).toBe(1);
    page.hide(false);
    await vi.advanceTimersByTimeAsync(10);
    expect(site.asked).toBe(2);
  });

  it('hardly asks at all with nowhere to ask', async () => {
    const site = new Site();
    site.bound = false;
    const { listener } = listen(site);
    listener.start();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(listener.hearing).toBe('unset');
    expect(site.asked).toBeLessThanOrEqual(11);
    site.bound = true;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(listener.hearing).toBe('listening');
  });
});
