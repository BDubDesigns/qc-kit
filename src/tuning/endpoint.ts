/**
 * `GET /api/tuning?code=moose-42&after=17` as a Cloudflare Pages Function: the changes sent to one
 * device since the last it had. A game's whole `functions/api/tuning.ts` is:
 *
 *     import { tuningEndpoint } from '@qcfailed/kit/tuning/endpoint';
 *     import { tuning } from '../../src/data/tuning';
 *     export const onRequest = tuningEndpoint(tuning.game);
 *
 * Read-only on purpose: nobody can turn a dial through the site. Changes are written with the
 * Cloudflare API by whoever the owner lets (README: "Sending a change").
 */
import { CODE } from './dials.ts';
import type { Sent } from './remote.ts';

/** The part of Cloudflare's D1 binding this uses. */
export interface Database {
  prepare: (sql: string) => {
    bind: (...values: (string | number)[]) => { all: () => Promise<{ results: unknown[] }> };
  };
}

export interface TuningContext {
  request: Request;
  env: Record<string, unknown>;
}

/**
 * The one table behind it, in a D1 database every game can share. Every change is a new row, numbered
 * as it's made, and no row is ever changed. Run it once, when the database is made.
 */
export const TUNING_TABLE = `CREATE TABLE IF NOT EXISTS tuning (
  n INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL DEFAULT (unixepoch()),
  game TEXT NOT NULL,
  -- The device it's for, as its screen says it: moose-42.
  code TEXT NOT NULL,
  -- A dial's id (drive.steer.perS), or undo, back or reset.
  what TEXT NOT NULL,
  -- In the units on the screen. NULL is the game's own number. For back, it's minutes.
  value REAL,
  -- What was said that led to it. It never leaves the database.
  why TEXT
);
CREATE INDEX IF NOT EXISTS tuning_newest ON tuning (game, code, n);`;

/** The index on (game, code, n) takes it straight to the newest, so asking again reads next to nothing. */
export const ASK = `SELECT n, what, value, unixepoch() - at AS ago FROM tuning
  WHERE game = ?1 AND code = ?2 AND n > ?3 ORDER BY n LIMIT 100`;

const reply = (body: { sent: Sent[] } | { error: string }, status: number): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

const isDatabase = (v: unknown): v is Database =>
  typeof v === 'object' && v !== null && typeof (v as Partial<Database>).prepare === 'function';

/** The Pages Function's `onRequest` for one game. Every game can share one database. */
export function tuningEndpoint(
  game: string,
  { binding = 'TUNING' } = {},
): (context: TuningContext) => Promise<Response> {
  return async ({ request, env }) => {
    if (request.method !== 'GET') return reply({ error: 'GET only' }, 405);
    const asked = new URL(request.url).searchParams;
    const code = asked.get('code') ?? '';
    const after = Number(asked.get('after') ?? 0);
    if (!CODE.test(code) || !Number.isSafeInteger(after) || after < 0)
      return reply({ error: 'Not a code' }, 400);
    const database = env[binding];
    // The usual cause is a Pages project, or its previews, without the binding.
    if (!isDatabase(database)) return reply({ error: `No ${binding} D1 binding` }, 501);
    try {
      const { results } = await database.prepare(ASK).bind(game, code, after).all();
      return reply({ sent: results as Sent[] }, 200);
    } catch {
      return reply({ error: 'The database did not answer' }, 500);
    }
  };
}
