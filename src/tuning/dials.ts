/**
 * tuning's dials: the numbers in a game's data that can be turned while it runs. The game lists them
 * in its own data; nothing here knows which game it's in.
 */
export interface Dial {
  /** Where the number lives in the game's data, such as `drive.steer.perS`. That's its name everywhere. */
  id: string;
  /** What it's called on the screen, and a few words on what turning it does. */
  name: string;
  says: string;
  /** How far it can be turned, and by how much at a time, in the units on the screen. */
  min: number;
  max: number;
  step: number;
  /** What comes after the number on the screen, with its own space if it wants one. */
  unit: string;
  /** What the data's number is multiplied by to get the one on the screen: 2.237 shows m/s as mph. */
  times: number;
}

/** Dials that belong together, on one page of the panel. */
export interface DialGroup {
  name: string;
  dials: readonly Dial[];
}

/** Every dial that's been turned, and what to, in the units on the screen. The rest are the game's own. */
export type Turned = Readonly<Record<string, number>>;

/** The data's number for a dial, or undefined where there isn't one. */
export function readAt(data: object, id: string): number | undefined {
  let at: unknown = data;
  for (const key of id.split('.')) {
    if (typeof at !== 'object' || at === null) return undefined;
    at = (at as Record<string, unknown>)[key];
  }
  return typeof at === 'number' ? at : undefined;
}

/** Puts a number in the data, where one already is. */
export function writeAt(data: object, id: string, value: number): void {
  const keys = id.split('.');
  const last = keys.pop() ?? '';
  let at = data as Record<string, unknown>;
  for (const key of keys) at = at[key] as Record<string, unknown>;
  at[last] = value;
}

/** As many places as the dial's steps have. */
export function tidy(dial: Pick<Dial, 'step'>, value: number): number {
  const places = Math.max(0, Math.ceil(-Math.log10(dial.step) - 1e-9));
  // Adding 0 turns a -0 into an ordinary one.
  return Number(value.toFixed(places)) + 0;
}

/** A dial's number as it's read out, such as `85 mph`. */
export const say = (dial: Pick<Dial, 'step' | 'unit'>, value: number): string =>
  `${String(tidy(dial, value))}${dial.unit}`;

/** What's wrong with a list of dials for this data, in words, by dial. Nothing when it's fine. */
export function dialProblems(data: object, groups: readonly DialGroup[]): string[] {
  const seen = new Set<string>();
  return groups.flatMap(({ dials }) =>
    dials.flatMap((dial) => {
      const own = readAt(data, dial.id);
      const twice = seen.has(dial.id);
      seen.add(dial.id);
      if (twice) return [`${dial.id} is listed twice`];
      if (own === undefined) return [`${dial.id} is not a number in the data`];
      const shown = tidy(dial, own * dial.times);
      if (dial.min >= dial.max) return [`${dial.id} has nowhere to turn`];
      if (shown < dial.min || shown > dial.max)
        return [`${dial.id} starts at ${say(dial, shown)}, outside its own range`];
      return [];
    }),
  );
}

/** What a game says about its live tuning, in its own data (README: tuning). */
export interface TuningRules {
  /** The game's name in the database, such as `snow-day`. One database can serve every game. */
  game: string;
  /** Where the site answers with changes (`functions/api/tuning.ts`), such as `./api/tuning`. */
  url: string;
  /** How often it asks while it's on (s), and the slowest it gets when there's no answer. */
  everyS: number;
  slowestS: number;
  /** How many changes this device remembers, for undo and "how was it five minutes ago". */
  keep: number;
  /** How long word of a change stays on the screen (s). */
  newsS: number;
  /** The panel's heading, and a page of dials for each group. */
  title: string;
  groups: readonly DialGroup[];
  /** The words a device's code starts with. The kit has its own (`CODE_WORDS`). */
  words?: readonly string[];
}

/** A device's code, such as `moose-42`: easy to say on a call, and to type. */
export const CODE = /^[a-z]{2,12}-\d{2}$/;

/** Short, and hard to mishear. */
export const CODE_WORDS: readonly string[] = [
  'badger',
  'beaver',
  'bison',
  'cedar',
  'cocoa',
  'eagle',
  'ember',
  'falcon',
  'heron',
  'husky',
  'maple',
  'marmot',
  'mitten',
  'moose',
  'otter',
  'pepper',
  'pickle',
  'raven',
  'salmon',
  'spruce',
  'tractor',
  'walnut',
];

/** Everything wrong with a game's tuning rules, in words, for its data checks. Nothing when it's fine. */
export function tuningProblems(
  data: object,
  rules: Pick<TuningRules, 'groups' | 'words'>,
): string[] {
  const { groups, words = CODE_WORDS } = rules;
  return [
    ...dialProblems(data, groups),
    ...groups.filter((g) => g.dials.length === 0).map((g) => `${g.name} has no dials`),
    ...(words.length === 0 ? ['There are no words for a code'] : []),
    ...words.filter((w) => !CODE.test(`${w}-10`)).map((w) => `"${w}" can't start a code`),
  ];
}
