import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { z } from 'zod';

const kept = vi.hoisted(() => new Map<string, string>());
vi.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => kept.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => void kept.set(key, value),
  deleteItemAsync: async (key: string) => void kept.delete(key),
}));

type Lib = typeof import('./api') & typeof import('./session') & typeof import('./connectivity');
let lib: Lib;
const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const refused = () => json(401, { error: { code: 'unauthorized', message: 'No' } });
const tokens = (n: number) => ({ accessToken: `access-${n}`, refreshToken: `refresh-${n}` });

/** A server where only one access token and one refresh token work. */
function server(valid: number) {
  fetch.mockImplementation(async (url, { headers, body }) => {
    await Promise.resolve();
    if (url.endsWith('/refresh')) {
      if (JSON.parse(String(body)).refreshToken !== `refresh-${valid}`) return refused();
      valid += 1;
      return json(200, tokens(valid));
    }
    const { Authorization } = headers as Record<string, string>;
    return Authorization === `Bearer access-${valid}` ? json(200, 'ok') : refused();
  });
}
const refreshes = () => fetch.mock.calls.filter(([url]) => url.endsWith('/refresh')).length;
const ask = () => lib.signedInApi('/v1/me/impact', z.string());

beforeEach(async () => {
  vi.resetModules();
  vi.stubGlobal('fetch', fetch.mockReset());
  vi.stubEnv('EXPO_PUBLIC_API_URL', 'http://api.test');
  kept.clear();
  kept.set('session', JSON.stringify(tokens(1)));
  lib = {
    ...(await import('./api')),
    ...(await import('./session')),
    ...(await import('./connectivity')),
  };
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it('sends the saved token', async () => {
  server(1);
  expect(await ask()).toBe('ok');
  expect(refreshes()).toBe(0);
});

it('renews a token that ran out, once for all requests, and keeps the new one', async () => {
  server(1);
  await lib.saveSession({ ...tokens(1), accessToken: 'old' });
  expect(await Promise.all([ask(), ask(), ask()])).toEqual(['ok', 'ok', 'ok']);
  expect(refreshes()).toBe(1);
  expect(JSON.parse(kept.get('session') ?? '')).toEqual(tokens(2));
  expect(await ask()).toBe('ok');
});

it('signs out when the server no longer knows the session', async () => {
  server(7);
  await expect(ask()).rejects.toMatchObject({ status: 401, code: 'unauthorized' });
  expect(await lib.getSession()).toBeUndefined();
  expect(kept.size).toBe(0);
  fetch.mockClear();
  await expect(ask()).rejects.toMatchObject({ status: 401 });
  expect(fetch).not.toHaveBeenCalled();
});

it('stays signed in when the network fails while renewing', async () => {
  fetch.mockImplementation(async (url) => {
    if (url.endsWith('/refresh')) throw new TypeError('Network request failed');
    return refused();
  });
  await expect(ask()).rejects.toThrow('Network request failed');
  expect(await lib.getSession()).toEqual(tokens(1));
});

it('does not renew for other errors', async () => {
  fetch.mockResolvedValue(json(503, { error: { code: 'unavailable', message: 'Later' } }));
  await expect(ask()).rejects.toMatchObject({ status: 503, code: 'unavailable' });
  expect(refreshes()).toBe(0);
});

it('accepts an empty answer, and gives up on one that never comes', async () => {
  fetch.mockResolvedValueOnce(new Response(null, { status: 204 }));
  expect(await lib.api('/v1/auth/otp', z.void(), { body: {} })).toBeUndefined();

  vi.useFakeTimers();
  fetch.mockImplementation(
    (_url, { signal }) =>
      new Promise((_, reject) => signal?.addEventListener('abort', () => reject(signal.reason))),
  );
  const answer = expect(lib.api('/v1/routes', z.unknown())).rejects.toThrow();
  await vi.advanceTimersByTimeAsync(15_000);
  await answer;
});

it('explains a wrong code and too many tries, and keeps the session of the right one', async () => {
  const { authService } = await import('../features/auth/api');
  const fail = (status: number, code: string) =>
    fetch.mockResolvedValueOnce(json(status, { error: { code, message: '' } }));
  const verify = () => authService.verifyCode('9876543210', '123456');

  fail(400, 'wrong_code');
  await expect(verify()).rejects.toMatchObject({ reason: 'wrongCode' });
  fail(429, 'rate_limited');
  await expect(authService.sendCode('9876543210')).rejects.toMatchObject({
    reason: 'tooManyTries',
  });
  fail(503, 'unavailable');
  await expect(verify()).rejects.toMatchObject({ status: 503 });
  fetch.mockResolvedValueOnce(json(200, tokens(5)));
  await verify();
  expect(JSON.parse(kept.get('session') ?? '')).toEqual(tokens(5));
});

it('knows it is offline when no server answers, and online again with any answer', async () => {
  fetch.mockRejectedValueOnce(new TypeError('Network request failed'));
  await expect(lib.api('/v1/routes', z.unknown())).rejects.toThrow(TypeError);
  expect(lib.isOnline()).toBe(false);

  // The server saying no is still an answer.
  fetch.mockResolvedValueOnce(json(503, { error: { code: 'unavailable', message: 'Later' } }));
  await expect(lib.api('/v1/routes', z.unknown())).rejects.toThrow();
  expect(lib.isOnline()).toBe(true);

  fetch.mockRejectedValueOnce(new TypeError('Network request failed'));
  expect(await lib.reachesServer()).toBe(false);
  expect(lib.isOnline()).toBe(true);
  lib.markOffline();
  fetch.mockResolvedValueOnce(new Response('ok'));
  expect(await lib.reachesServer()).toBe(true);
  expect(fetch.mock.calls.at(-1)?.[0]).toBe('http://api.test/health');
  expect(lib.isOnline()).toBe(true);
});
