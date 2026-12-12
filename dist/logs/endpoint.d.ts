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
import { type UploadRules } from './upload.ts';
/** The little of Cloudflare's KV binding this uses (no @cloudflare/workers-types for one call). */
export interface LogStore {
    put(key: string, value: string, options: {
        expirationTtl: number;
        metadata: Record<string, unknown>;
    }): Promise<void>;
}
/** What a Pages Function is handed: the request, and the project's bindings. */
export interface LogsContext {
    request: Request;
    env: Record<string, unknown>;
}
export interface EndpointOptions {
    /** The KV binding's name on the Pages project (Settings → Bindings). Default `LOGS`. */
    binding?: string;
    /** Random bytes for the code. Default `crypto.getRandomValues`; tests pass their own. */
    random?: (length: number) => Uint8Array;
    /** The time the key is stamped with. Default now. */
    now?: () => Date;
}
/** The Pages Function's `onRequest` for these rules. */
export declare function logsEndpoint(rules: UploadRules, options?: EndpointOptions): (context: LogsContext) => Promise<Response>;
