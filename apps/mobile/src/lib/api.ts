import { errorBody, session, type ErrorCode, type Session } from '@devbus/shared';
import type { z } from 'zod';

import { isNetworkError, markOffline, markOnline } from './connectivity';
import { clearSession, getSession, saveSession } from './session';

/** A weak network can leave a request hanging for minutes. */
const PATIENCE_MS = 15_000;
/** Asking whether the server is there again needs no patience: it asks again soon. */
const PROBE_MS = 5000;

export class ApiError extends Error {
  constructor(
    readonly status: number,
    /** Missing when the answer did not come from our API, as from a proxy. */
    readonly code?: ErrorCode,
    message = `API answered ${status}`,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type Options = { body?: unknown; method?: 'GET' | 'POST' | 'PATCH' | 'DELETE' };
type Path = `/v1/${string}`;

/** Calls the API and checks the answer against a schema. Use z.void() when there is no answer. */
export async function api<Schema extends z.ZodType>(
  path: Path,
  schema: Schema,
  { token, body, method = body === undefined ? 'GET' : 'POST' }: Options & { token?: string } = {},
): Promise<z.infer<Schema>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PATIENCE_MS);
  try {
    let response: Response;
    try {
      response = await fetch(baseUrl() + path, {
        method,
        headers: {
          ...(body === undefined ? null : { 'Content-Type': 'application/json' }),
          ...(token ? { Authorization: `Bearer ${token}` } : null),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
    } catch (error) {
      if (isNetworkError(error)) markOffline();
      throw error;
    }
    markOnline();
    if (!response.ok) throw await readError(response);
    return schema.parse(response.status === 204 ? undefined : await response.json());
  } finally {
    clearTimeout(timer);
  }
}

/** The same for a signed-in rider. An access token that has run out is renewed on the way. */
export async function signedInApi<Schema extends z.ZodType>(
  path: Path,
  schema: Schema,
  options?: Options,
): Promise<z.infer<Schema>> {
  const { accessToken } = await requireSession();
  try {
    return await api(path, schema, { ...options, token: accessToken });
  } catch (error) {
    if (!isSignedOut(error)) throw error;
  }
  const renewed = await renew(accessToken);
  return api(path, schema, { ...options, token: renewed.accessToken });
}

let renewing: { since: number; session: Promise<Session> } | undefined;

/** One at a time: each refresh token works once, and several requests can find out together. */
function renew(expired: string) {
  const since = Date.now();
  // Timers stop in the background, where the timeout above cannot end a request that hangs.
  if (renewing && since - renewing.since < PATIENCE_MS) return renewing.session;
  const current = {
    since,
    session: renewSession(expired).finally(() => {
      if (renewing === current) renewing = undefined;
    }),
  };
  renewing = current;
  return current.session;
}

async function renewSession(expired: string) {
  const current = await requireSession();
  // Renewed for another request while this one was on its way.
  if (current.accessToken !== expired) return current;
  try {
    const { refreshToken } = current;
    const next = await api('/v1/auth/refresh', session, { body: { refreshToken } });
    await saveSession(next);
    return next;
  } catch (error) {
    // Only when the server says so. Without a network the rider stays signed in.
    if (isSignedOut(error)) await clearSession();
    throw error;
  }
}

async function requireSession() {
  const current = await getSession();
  if (!current) throw new ApiError(401, 'unauthorized', 'Not signed in');
  return current;
}

const isSignedOut = (error: unknown) => error instanceof ApiError && error.status === 401;

async function readError(response: Response) {
  const { data } = errorBody.safeParse(await response.json().catch(() => undefined));
  return new ApiError(response.status, data?.error.code, data?.error.message);
}

/** Whether the server answers at all, whatever it says. Never fails. */
export async function reachesServer() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_MS);
  try {
    await fetch(`${baseUrl()}/health`, { signal: controller.signal });
    markOnline();
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** Set in apps/mobile/.env. On a phone, use the computer's network address, not localhost. */
export function baseUrl() {
  const url = process.env.EXPO_PUBLIC_API_URL;
  if (!url) throw new Error('EXPO_PUBLIC_API_URL is not set');
  return url;
}
