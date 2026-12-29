/** The part of Cloudflare's D1 binding this uses. */
export interface Database {
    prepare: (sql: string) => {
        bind: (...values: (string | number)[]) => {
            all: () => Promise<{
                results: unknown[];
            }>;
        };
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
export declare const TUNING_TABLE = "CREATE TABLE IF NOT EXISTS tuning (\n  n INTEGER PRIMARY KEY AUTOINCREMENT,\n  at INTEGER NOT NULL DEFAULT (unixepoch()),\n  game TEXT NOT NULL,\n  -- The device it's for, as its screen says it: moose-42.\n  code TEXT NOT NULL,\n  -- A dial's id (drive.steer.perS), or undo, back or reset.\n  what TEXT NOT NULL,\n  -- In the units on the screen. NULL is the game's own number. For back, it's minutes.\n  value REAL,\n  -- What was said that led to it. It never leaves the database.\n  why TEXT\n);\nCREATE INDEX IF NOT EXISTS tuning_newest ON tuning (game, code, n);";
/** The index on (game, code, n) takes it straight to the newest, so asking again reads next to nothing. */
export declare const ASK = "SELECT n, what, value, unixepoch() - at AS ago FROM tuning\n  WHERE game = ?1 AND code = ?2 AND n > ?3 ORDER BY n LIMIT 100";
/** The Pages Function's `onRequest` for one game. Every game can share one database. */
export declare function tuningEndpoint(game: string, { binding }?: {
    binding?: string | undefined;
}): (context: TuningContext) => Promise<Response>;
