import { errorBody } from '@devbus/shared';
import type { InjectOptions } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildApp } from './app';
import { readEnv } from './env';

// Nothing listens on port 1: these tests need neither PostgreSQL nor Redis.
const source = {
  NODE_ENV: 'test',
  LOG_LEVEL: 'silent',
  DATABASE_URL: 'postgres://devbus:devbus@127.0.0.1:1/devbus',
  REDIS_URL: 'redis://127.0.0.1:1',
  JWT_SECRET: 'test-secret-that-is-long-enough-123',
  PHONE_SALT: 'test-salt-that-is-long-enough-12345',
  CORS_ORIGINS: 'https://devbus.example, http://localhost:8081',
};
const tripId = '0190b5a4-7c1e-7d3a-9f00-0123456789ab';

let app: Awaited<ReturnType<typeof buildApp>>;
beforeAll(async () => {
  app = await buildApp(readEnv(source));
  app.get('/broken', async () => {
    throw new Error('secret detail');
  });
});
afterAll(() => app.close());

/** Checks the shape of every error on the way. */
async function failing(options: InjectOptions | string) {
  const response = await app.inject(options);
  return { status: response.statusCode, ...errorBody.strict().parse(response.json()).error };
}

describe('environment', () => {
  it('names every variable that is wrong', () => {
    const { JWT_SECRET: _, ...rest } = source;
    expect(() => readEnv({ ...rest, REDIS_URL: 'http://redis' })).toThrow(
      /REDIS_URL[\s\S]*JWT_SECRET/,
    );
  });

  it('makes production name its SMS provider', () => {
    const production = { ...source, NODE_ENV: 'production' };
    expect(() => readEnv(production)).toThrow(/SMS_PROVIDER/);
    expect(readEnv({ ...production, SMS_PROVIDER: 'console' }).SMS_PROVIDER).toBe('console');
    expect(readEnv(source).SMS_PROVIDER).toBe('console');
  });

  it('reads the list of websites', () => {
    expect(readEnv(source).CORS_ORIGINS).toEqual([
      'https://devbus.example',
      'http://localhost:8081',
    ]);
    expect(readEnv({ ...source, CORS_ORIGINS: '' }).CORS_ORIGINS).toEqual([]);
    expect(() => readEnv({ ...source, CORS_ORIGINS: '*' })).toThrow(/CORS_ORIGINS/);
  });
});

describe('errors', () => {
  it('refuses a bad phone number and names the field', async () => {
    const payload = { phone: '12345' };
    const error = await failing({ method: 'POST', url: '/v1/auth/otp', payload });
    expect(error).toMatchObject({ status: 400, code: 'invalid_request' });
    expect(error.message).toMatch(/^phone: /);
  });

  it('refuses a body that is not JSON', async () => {
    const headers = { 'content-type': 'application/json' };
    const error = await failing({ method: 'POST', url: '/v1/auth/otp', payload: '{', headers });
    expect(error).toMatchObject({ status: 400, code: 'invalid_request' });
  });

  it('sends no code while Redis cannot count them', async () => {
    const payload = { phone: '9876543210' };
    const error = await failing({ method: 'POST', url: '/v1/auth/otp', payload });
    expect(error.status).toBeGreaterThanOrEqual(500);
  });

  it('refuses to delete an account without a token', async () => {
    const error = await failing({ method: 'DELETE', url: '/v1/me' });
    expect(error).toMatchObject({ status: 401, code: 'unauthorized' });
  });

  it('gives nobody’s data without a token', async () => {
    const error = await failing({ method: 'GET', url: '/v1/me/export' });
    expect(error).toMatchObject({ status: 401, code: 'unauthorized' });
  });

  it('refuses location points without a token', async () => {
    const url = `/v1/trips/${tripId}/points`;
    const error = await failing({ method: 'POST', url, payload: { points: [] } });
    expect(error).toMatchObject({ status: 401, code: 'unauthorized' });
  });

  it('checks the points of a signed-in rider', async () => {
    const token = app.jwt.sign({ sub: 'user-1', role: 'rider' });
    const error = await failing({
      method: 'POST',
      url: `/v1/trips/${tripId}/points`,
      headers: { authorization: `Bearer ${token}` },
      payload: { points: [] },
    });
    expect(error).toMatchObject({ status: 400, code: 'invalid_request' });
  });

  it('says which endpoints do not exist', async () => {
    expect(await failing('/v1/nothing')).toMatchObject({ status: 404, code: 'not_found' });
  });

  it('keeps the details of an unexpected failure to itself', async () => {
    const error = await failing('/broken');
    expect(error).toEqual({ status: 500, code: 'internal', message: 'Something went wrong' });
  });
});

it('sends security headers, and lets in only the listed websites', async () => {
  const from = (origin: string) => app.inject({ url: '/v1/routes', headers: { origin } });
  const allowed = await from('https://devbus.example');
  expect(allowed.headers).toMatchObject({
    'access-control-allow-origin': 'https://devbus.example',
    'x-content-type-options': 'nosniff',
    'x-request-id': expect.any(String),
  });
  const other = await from('https://other.example');
  expect(other.headers['access-control-allow-origin']).toBeUndefined();
});

it('reports the database and Redis as down', async () => {
  const response = await app.inject('/health');
  expect(response.statusCode).toBe(503);
  expect(response.json()).toEqual({ status: 'down', checks: { db: 'down', redis: 'down' } });
});

describe('the admin page', () => {
  it('is served with its script from a file of its own, which the page’s policy allows', async () => {
    const page = await app.inject('/admin');
    expect(page.statusCode).toBe(200);
    expect(page.headers['content-type']).toMatch(/^text\/html/);
    expect(page.body).toContain('<script src="/admin/admin.js"></script>');
    expect(page.body).not.toMatch(/<script>/);
    expect(String(page.headers['content-security-policy'])).toContain("script-src 'self'");

    const script = await app.inject('/admin/admin.js');
    expect(script.statusCode).toBe(200);
    expect(script.headers['content-type']).toMatch(/^text\/javascript/);
    // What the server sends is put in as text, never as HTML.
    expect(script.body).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML/);
  });

  it('asks for a signed-in admin before it lists anything', async () => {
    expect((await failing('/v1/admin/flags')).status).toBe(401);
  });
});
