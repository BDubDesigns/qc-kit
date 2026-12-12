import { describe, expect, it } from 'vitest';
import { EventLogger, MemorySink, type EventSink, type LogEvent } from '../src/logs/logger.ts';
import {
  buildLabel,
  byteLength,
  checkLogExport,
  CODE_LETTERS,
  fitExport,
  logExportJson,
  uploadCode,
  uploadKey,
} from '../src/logs/upload.ts';
import { logsEndpoint, type LogStore } from '../src/logs/endpoint.ts';

const clock = (start = 1_000) => {
  let t = start;
  return { now: () => t++ };
};

describe('EventLogger', () => {
  it('numbers events in order, stamps them and stores them', async () => {
    const sink = new MemorySink();
    const logger = new EventLogger(sink, 's1', clock());
    logger.log('session.start', { build: 'main @ abc1234' });
    logger.log('care.start');
    expect(await logger.readAll()).toEqual([
      { seq: 0, t: 1000, session: 's1', type: 'session.start', data: { build: 'main @ abc1234' } },
      { seq: 1, t: 1001, session: 's1', type: 'care.start' },
    ]);
  });

  it('never throws when storing fails, and says so', async () => {
    const failing: EventSink = {
      append: () => Promise.reject(new Error('disk full')),
      readAll: () => Promise.resolve([]),
    };
    const problems: string[] = [];
    const logger = new EventLogger(failing, 's', clock(), (type) => problems.push(type));
    expect(() => {
      logger.log('a');
    }).not.toThrow();
    await logger.flush();
    expect(problems).toEqual(['a']);
  });

  it('tells listeners as it logs, until they unsubscribe', () => {
    const logger = new EventLogger(new MemorySink(), 's', clock());
    const heard: string[] = [];
    const stop = logger.onLog((event) => heard.push(event.type));
    logger.log('one');
    stop();
    logger.log('two');
    expect(heard).toEqual(['one']);
  });
});

const events = (n: number, pad = 0): LogEvent[] =>
  Array.from({ length: n }, (_, seq) => ({
    seq,
    t: seq,
    session: 's',
    type: 'x',
    data: { pad: 'p'.repeat(pad) },
  }));

describe('log exports', () => {
  const now = new Date('2026-12-11T13:42:05Z');

  it('checks an export and reads what it holds', () => {
    const json = logExportJson(events(2), 'main @ abc', now);
    const checked = checkLogExport(json, 10_000);
    expect(checked.ok && checked.log.events.length).toBe(2);
    expect(checked.ok && checked.bytes).toBe(byteLength(json));
  });

  it.each([
    ['not JSON', '{', 400],
    ['an array', '[]', 400],
    ['no date', JSON.stringify({ exportedAt: 'soon', build: 'b', events: [] }), 400],
    ['no build', JSON.stringify({ exportedAt: now.toISOString(), build: '', events: [] }), 400],
    ['no events', JSON.stringify({ exportedAt: now.toISOString(), build: 'b' }), 400],
  ])('turns away %s', (_, text, status) => {
    const checked = checkLogExport(text, 10_000);
    expect(!checked.ok && checked.status).toBe(status);
  });

  it('turns away an export over the cap with 413', () => {
    const checked = checkLogExport(logExportJson(events(50, 50), 'b', now), 1000);
    expect(!checked.ok && checked.status).toBe(413);
  });

  it('counts bytes as UTF-8', () => {
    expect(byteLength('🦄')).toBe(4);
  });

  it('sends everything when it fits', () => {
    const fit = fitExport(events(10), 'b', now, 100_000);
    expect(fit.dropped).toBe(0);
    expect(JSON.parse(fit.json)).not.toHaveProperty('dropped');
  });

  it('leaves out the oldest events to fit under the cap, and says how many', () => {
    const all = events(200, 40);
    const fit = fitExport(all, 'b', now, 4000);
    expect(fit.bytes).toBeLessThanOrEqual(4000);
    expect(fit.dropped).toBeGreaterThan(0);
    const body = JSON.parse(fit.json) as { events: LogEvent[]; dropped: number };
    expect(body.dropped).toBe(fit.dropped);
    expect(body.events.at(-1)?.seq).toBe(199);
    expect(body.events[0]?.seq).toBe(fit.dropped);
    // As many as fit: one more and it wouldn't.
    expect(
      byteLength(logExportJson(all.slice(fit.dropped - 1), 'b', now, fit.dropped - 1)),
    ).toBeGreaterThan(4000);
  });

  it('makes codes without letters that read alike', () => {
    const code = uploadCode(new Uint8Array([0, 1, 30, 31, 255]), 5);
    expect(code).toHaveLength(5);
    expect(code).toMatch(/^[A-HJKMNP-Z2-9]+$/);
    expect(CODE_LETTERS).not.toMatch(/[01ILO]/);
  });

  it('keys uploads by time, branch and code', () => {
    expect(uploadKey(now, 'claude/logging-kit @ 8a9b4fb', 'K7QX', 40)).toBe(
      '20261211-134205-claude-logging-kit-K7QX',
    );
    expect(uploadKey(now, 'a-very-long-branch-name', 'K7QX', 6)).toBe(
      '20261211-134205-a-very-K7QX',
    );
    expect(uploadKey(now, ' @ x', 'K7QX', 40)).toBe('20261211-134205-unknown-K7QX');
  });

  it('labels builds', () => {
    expect(buildLabel('main', '8a9b4fb1234')).toBe('main @ 8a9b4fb');
    expect(buildLabel(undefined, undefined)).toBe('dev');
    expect(buildLabel('', 'abc')).toBe('dev @ abc');
  });
});

describe('logsEndpoint', () => {
  const rules = { maxBytes: 2000, keepDays: 90, codeLength: 4, branchChars: 40 };
  const kept: { key: string; value: string; ttl: number; metadata: Record<string, unknown> }[] = [];
  const LOGS: LogStore = {
    put: (key, value, options) => {
      kept.push({ key, value, ttl: options.expirationTtl, metadata: options.metadata });
      return Promise.resolve();
    },
  };
  const onRequest = logsEndpoint(rules, {
    random: (n) => new Uint8Array(n).fill(9),
    now: () => new Date('2026-12-11T13:42:05Z'),
  });
  const post = (body: string, headers: Record<string, string> = {}) =>
    new Request('https://x.pages.dev/api/logs', { method: 'POST', body, headers });

  it('keeps a log for keepDays and answers with its code', async () => {
    kept.length = 0;
    const body = logExportJson(events(3), 'main @ 8a9b4fb', new Date());
    const response = await onRequest({ request: post(body), env: { LOGS } });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ code: 'KKKK', key: '20261211-134205-main-KKKK' });
    expect(kept).toEqual([
      {
        key: '20261211-134205-main-KKKK',
        value: body,
        ttl: 90 * 86_400,
        metadata: { build: 'main @ 8a9b4fb', events: 3, bytes: byteLength(body) },
      },
    ]);
  });

  it('takes only POST, and has no way to read a log back', async () => {
    const response = await onRequest({
      request: new Request('https://x.pages.dev/api/logs'),
      env: { LOGS },
    });
    expect(response.status).toBe(405);
  });

  it('turns away a body over the cap, however it says it is', async () => {
    const big = logExportJson(events(40, 60), 'b', new Date());
    expect((await onRequest({ request: post(big), env: { LOGS } })).status).toBe(413);
    const lying = post('{}', { 'content-length': '999999' });
    expect((await onRequest({ request: lying, env: { LOGS } })).status).toBe(413);
  });

  it('turns away what is not a log', async () => {
    const response = await onRequest({ request: post('{"nope":1}'), env: { LOGS } });
    expect(response.status).toBe(400);
  });

  it('says plainly when the KV binding is missing', async () => {
    const response = await onRequest({ request: post('{}'), env: {} });
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: 'No LOGS KV binding' });
  });
});

describe('qc-read-log', () => {
  it('finds the newest log ending in the code, whatever its case', async () => {
    const { keyForCode } = await import('../src/logs/read.ts');
    const keys = [
      '20261101-090000-main-K7QX',
      '20261211-134205-claude-logs-K7QX',
      '20261211-134300-main-ABCD',
    ];
    expect(keyForCode(keys, 'k7qx')).toBe('20261211-134205-claude-logs-K7QX');
    expect(keyForCode(keys, 'ZZZZ')).toBeUndefined();
  });
});
