import type { z } from 'zod';

export class ApiError extends Error {
  constructor(readonly status: number) {
    super(`API answered ${status}`);
    this.name = 'ApiError';
  }
}

/** Calls the API and checks the answer against a schema from @devbus/shared. */
export async function api<Schema extends z.ZodType>(
  path: `/v1/${string}`,
  schema: Schema,
  { token, body, method = body === undefined ? 'GET' : 'POST' }: ApiOptions = {},
): Promise<z.infer<Schema>> {
  const response = await fetch(baseUrl() + path, {
    method,
    headers: {
      ...(body === undefined ? null : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : null),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw new ApiError(response.status);
  return schema.parse(await response.json());
}

type ApiOptions = { token?: string; body?: unknown; method?: 'GET' | 'POST' | 'DELETE' };

/** Set in apps/mobile/.env. On a phone, use the computer's network address, not localhost. */
export function baseUrl() {
  const url = process.env.EXPO_PUBLIC_API_URL;
  if (!url) throw new Error('EXPO_PUBLIC_API_URL is not set');
  return url;
}
