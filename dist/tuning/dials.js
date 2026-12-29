/** The data's number for a dial, or undefined where there isn't one. */
export function readAt(data, id) {
    let at = data;
    for (const key of id.split('.')) {
        if (typeof at !== 'object' || at === null)
            return undefined;
        at = at[key];
    }
    return typeof at === 'number' ? at : undefined;
}
/** Puts a number in the data, where one already is. */
export function writeAt(data, id, value) {
    const keys = id.split('.');
    const last = keys.pop() ?? '';
    let at = data;
    for (const key of keys)
        at = at[key];
    at[last] = value;
}
/** As many places as the dial's steps have. */
export function tidy(dial, value) {
    const places = Math.max(0, Math.ceil(-Math.log10(dial.step) - 1e-9));
    // Adding 0 turns a -0 into an ordinary one.
    return Number(value.toFixed(places)) + 0;
}
/** A dial's number as it's read out, such as `85 mph`. */
export const say = (dial, value) => `${String(tidy(dial, value))}${dial.unit}`;
/** What's wrong with a list of dials for this data, in words, by dial. Nothing when it's fine. */
export function dialProblems(data, groups) {
    const seen = new Set();
    return groups.flatMap(({ dials }) => dials.flatMap((dial) => {
        const own = readAt(data, dial.id);
        const twice = seen.has(dial.id);
        seen.add(dial.id);
        if (twice)
            return [`${dial.id} is listed twice`];
        if (own === undefined)
            return [`${dial.id} is not a number in the data`];
        const shown = tidy(dial, own * dial.times);
        if (dial.min >= dial.max)
            return [`${dial.id} has nowhere to turn`];
        if (shown < dial.min || shown > dial.max)
            return [`${dial.id} starts at ${say(dial, shown)}, outside its own range`];
        return [];
    }));
}
/** A device's code, such as `moose-42`: easy to say on a call, and to type. */
export const CODE = /^[a-z]{2,12}-\d{2}$/;
/** Short, and hard to mishear. */
export const CODE_WORDS = [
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
export function tuningProblems(data, rules) {
    const { groups, words = CODE_WORDS } = rules;
    return [
        ...dialProblems(data, groups),
        ...groups.filter((g) => g.dials.length === 0).map((g) => `${g.name} has no dials`),
        ...(words.length === 0 ? ['There are no words for a code'] : []),
        ...words.filter((w) => !CODE.test(`${w}-10`)).map((w) => `"${w}" can't start a code`),
    ];
}
