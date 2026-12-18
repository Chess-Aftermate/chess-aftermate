import { describe, expect, it, vi } from 'vitest';
import { createHttpClient } from '../src/index.ts';

const URL_A = 'https://api.example/a';
const reply = (body: string, init?: ResponseInit): Response => new Response(body, init);
const client = (fetch: unknown) =>
  createHttpClient({ fetch: fetch as typeof globalThis.fetch, timeoutMs: 30, retryDelayMs: 1 });

describe('createHttpClient (FR-1.4)', () => {
  it.each([429, 500, 503])('retries once on %i', async (status) => {
    const fetch = vi.fn().mockResolvedValueOnce(reply('', { status })).mockResolvedValueOnce(reply('{"ok":1}'));
    await expect(client(fetch).getJson(URL_A)).resolves.toEqual({ ok: 1 });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('gives up after one retry, and does not retry a 404', async () => {
    const down = vi.fn(async () => reply('', { status: 500 }));
    await expect(client(down).getJson(URL_A)).rejects.toMatchObject({ code: 'http', status: 500 });
    expect(down).toHaveBeenCalledTimes(2);
    const missing = vi.fn(async () => reply('', { status: 404 }));
    await expect(client(missing).getJson(URL_A)).rejects.toMatchObject({ status: 404 });
    expect(missing).toHaveBeenCalledTimes(1);
  });

  it.each([403, 503])('reports a bot check (%i) and never retries it', async (status) => {
    const fetch = vi.fn(async () => reply('<html>', { status, headers: { 'cf-mitigated': 'challenge' } }));
    await expect(client(fetch).getJson(URL_A)).rejects.toMatchObject({ code: 'blocked' });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('reports timeouts, network errors and bodies that are not JSON', async () => {
    const hang = (_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => init.signal!.addEventListener('abort', () => reject(new Error('aborted'))));
    await expect(client(hang).getJson(URL_A)).rejects.toMatchObject({ code: 'timeout' });
    await expect(client(vi.fn().mockRejectedValue(new TypeError('x'))).getJson(URL_A)).rejects.toMatchObject({ code: 'network' });
    await expect(client(async () => reply('<html>')).getJson(URL_A)).rejects.toMatchObject({ code: 'not-json' });
  });

  it('runs one request at a time per host, and continues after a failure', async () => {
    let active = 0;
    let peak = 0;
    const fetch = vi.fn(async (url: string) => {
      peak = Math.max(peak, ++active);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active--;
      return reply('{}', { status: url.endsWith('bad') ? 404 : 200 });
    });
    const http = client(fetch);
    const results = await Promise.allSettled(['bad', 'b', 'c'].map((p) => http.getJson(`https://api.example/${p}`)));
    expect(results.map((r) => r.status)).toEqual(['rejected', 'fulfilled', 'fulfilled']);
    expect(peak).toBe(1);
  });
});
