import { afterAll, beforeAll, expect, it } from 'vitest';

import { buildApp } from './app';

// Nothing listens on port 1: these tests need neither PostgreSQL nor Redis.
const env = {
  PORT: 0,
  DATABASE_URL: 'postgres://devbus:devbus@127.0.0.1:1/devbus',
  REDIS_URL: 'redis://127.0.0.1:1',
  JWT_SECRET: 'test-secret-that-is-long-enough-123',
};
const tripId = '0190b5a4-7c1e-7d3a-9f00-0123456789ab';

let app: Awaited<ReturnType<typeof buildApp>>;
beforeAll(async () => {
  app = await buildApp(env, { logger: false });
});
afterAll(() => app.close());

it('answers the health check', async () => {
  const response = await app.inject('/health');
  expect(response.json()).toEqual({ ok: true });
});

it('refuses a bad phone number and names the field', async () => {
  const response = await app.inject({
    method: 'POST',
    url: '/v1/auth/otp',
    payload: { phone: '12345' },
  });
  expect(response.statusCode).toBe(400);
  expect(response.json().issues[0].path).toBe('phone');
});

it('refuses location points without a token', async () => {
  const response = await app.inject({
    method: 'POST',
    url: `/v1/trips/${tripId}/points`,
    payload: { points: [] },
  });
  expect(response.statusCode).toBe(401);
});

it('checks the points of a signed-in rider', async () => {
  const token = app.jwt.sign({ sub: 'user-1', role: 'rider' });
  const response = await app.inject({
    method: 'POST',
    url: `/v1/trips/${tripId}/points`,
    headers: { authorization: `Bearer ${token}` },
    payload: { points: [] },
  });
  expect(response.statusCode).toBe(400);
});

it('says which endpoints are not built', async () => {
  const response = await app.inject('/v1/routes');
  expect(response.statusCode).toBe(501);
});
