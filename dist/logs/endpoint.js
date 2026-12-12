/**
 * `POST /api/logs` as a Cloudflare Pages Function: a phone's "Send logs" posts its log export
 * here, it's kept in a Workers KV namespace until it expires, and the answer is a short code to
 * quote. A game's whole `functions/api/logs.ts` is:
 *
 *     import { logsEndpoint } from '@qcfailed/kit/logs/endpoint';
 *     import { logUpload } from '../../src/data/logUpload';
 *     export const onRequest = logsEndpoint(logUpload);
 *
 * Write-only on purpose: there's no way to read a log back through the site. Logs are read with
 * the Cloudflare API and the owner's token (README: "Reading a log back").
 */
import { checkLogExport, uploadCode, uploadKey } from "./upload.js";
const DAY_S = 24 * 60 * 60;
const reply = (body, status, headers = {}) => new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers },
});
/** The body as text, or undefined once it goes over `maxBytes` (it stops reading there). */
async function readCapped(request, maxBytes) {
    if (!request.body)
        return '';
    const reader = request.body.getReader();
    const chunks = [];
    let bytes = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done)
            break;
        bytes += value.length;
        if (bytes > maxBytes) {
            await reader.cancel();
            return undefined;
        }
        chunks.push(value);
    }
    const all = new Uint8Array(bytes);
    let at = 0;
    for (const chunk of chunks) {
        all.set(chunk, at);
        at += chunk.length;
    }
    return new TextDecoder().decode(all);
}
const isStore = (value) => typeof value === 'object' &&
    value !== null &&
    typeof value.put === 'function';
/** The Pages Function's `onRequest` for these rules. */
export function logsEndpoint(rules, options = {}) {
    const binding = options.binding ?? 'LOGS';
    const random = options.random ?? ((length) => crypto.getRandomValues(new Uint8Array(length)));
    const now = options.now ?? (() => new Date());
    const tooBig = { error: `Logs over ${String(rules.maxBytes)} bytes aren't taken` };
    return async ({ request, env }) => {
        if (request.method !== 'POST')
            return reply({ error: 'POST only' }, 405, { allow: 'POST' });
        const store = env[binding];
        // Say so plainly: the usual cause is a Pages project (or its preview) without the binding.
        if (!isStore(store))
            return reply({ error: `No ${binding} KV binding` }, 500);
        const declared = Number(request.headers.get('content-length'));
        if (declared > rules.maxBytes)
            return reply(tooBig, 413);
        const text = await readCapped(request, rules.maxBytes);
        if (text === undefined)
            return reply(tooBig, 413);
        const checked = checkLogExport(text, rules.maxBytes);
        if (!checked.ok)
            return reply({ error: checked.error }, checked.status);
        const code = uploadCode(random(rules.codeLength), rules.codeLength);
        const key = uploadKey(now(), checked.log.build, code, rules.branchChars);
        await store.put(key, text, {
            expirationTtl: rules.keepDays * DAY_S,
            metadata: {
                build: checked.log.build,
                events: checked.log.events.length,
                bytes: checked.bytes,
            },
        });
        return reply({ code, key }, 200);
    };
}
