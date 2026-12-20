import { z } from 'zod';

export const ERROR_CODES = [
  'invalid_request',
  'wrong_code',
  'unauthorized',
  'forbidden',
  'not_found',
  'rate_limited',
  'not_built',
  'unavailable',
  'internal',
] as const;
export const errorCode = z.enum(ERROR_CODES);
export type ErrorCode = z.infer<typeof errorCode>;

/** What the API answers whenever something goes wrong. */
export const errorBody = z.object({
  error: z.object({ code: errorCode, message: z.string() }),
});
export type ErrorBody = z.infer<typeof errorBody>;

const healthState = z.enum(['ok', 'down']);

/** Answer of GET /health: status 200 when all is well, 503 when anything is down. */
export const health = z.object({
  status: healthState,
  checks: z.object({ db: healthState, redis: healthState }),
});
export type Health = z.infer<typeof health>;
