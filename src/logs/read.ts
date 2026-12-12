/**
 * qc-read-log K7QX: fetches the log a phone sent (the code it showed) from the game's LOGS KV
 * namespace with the Cloudflare API, and saves it as `log-K7QX.json` (or the path given second).
 *
 *     CLOUDFLARE_API_TOKEN=… CLOUDFLARE_ACCOUNT_ID=… LOGS_NAMESPACE_ID=… npx qc-read-log K7QX
 *
 * The token needs "Workers KV Storage: Read". Keep it in the environment, never in a repo, a
 * chat or a note. Keys are `<time>-<branch>-<code>`, so it lists them and takes the newest one
 * ending in the code (codes are short, so an old one can repeat; the newest is the one meant).
 */
import { writeFile } from 'node:fs/promises';

/** The newest key that ends in `-<code>` (keys start with their time, so they sort by it). */
export function keyForCode(keys: readonly string[], code: string): string | undefined {
  const ending = `-${code.trim().toUpperCase()}`;
  return keys
    .filter((key) => key.endsWith(ending))
    .sort()
    .at(-1);
}

interface KeyList {
  result: { name: string }[];
  result_info?: { cursor?: string };
  success: boolean;
  errors?: { message: string }[];
}

/** The command: `qc-read-log <code> [file]`, its settings from the environment. */
export async function main(): Promise<void> {
  const [code, out] = process.argv.slice(2);
  const token = process.env['CLOUDFLARE_API_TOKEN'];
  const account = process.env['CLOUDFLARE_ACCOUNT_ID'];
  const namespace = process.env['LOGS_NAMESPACE_ID'];
  if (!code || !token || !account || !namespace) {
    console.error(
      'Usage: CLOUDFLARE_API_TOKEN=… CLOUDFLARE_ACCOUNT_ID=… LOGS_NAMESPACE_ID=… qc-read-log <code> [file]',
    );
    process.exit(2);
  }
  const base = `https://api.cloudflare.com/client/v4/accounts/${account}/storage/kv/namespaces/${namespace}`;
  const headers = { authorization: `Bearer ${token}` };
  const keys: string[] = [];
  let cursor: string | undefined;
  do {
    const url = `${base}/keys?limit=1000${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
    const list = (await (await fetch(url, { headers })).json()) as KeyList;
    if (!list.success) {
      throw new Error(`Listing keys failed: ${JSON.stringify(list.errors ?? list)}`);
    }
    keys.push(...list.result.map((key) => key.name));
    cursor = list.result_info?.cursor || undefined;
  } while (cursor);
  const key = keyForCode(keys, code);
  if (!key)
    throw new Error(`No log ending in -${code.toUpperCase()} (${String(keys.length)} kept)`);
  const response = await fetch(`${base}/values/${encodeURIComponent(key)}`, { headers });
  if (!response.ok) throw new Error(`Reading ${key} failed: ${String(response.status)}`);
  const text = await response.text();
  const file = out ?? `log-${code.toUpperCase()}.json`;
  await writeFile(file, text);
  console.log(`${key} → ${file} (${String(text.length)} bytes)`);
}
