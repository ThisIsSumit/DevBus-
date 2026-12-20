import { fileURLToPath } from 'node:url';

import { migrateDb, schema } from '@devbus/db';
import { nearbyStop, route as routeSchema, session, stopArrivals } from '@devbus/shared';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import type { Road, Timetable } from '../seed/files';
import { seedRoute, stableId } from '../seed/seedRoute';

import { buildApp } from './app';
import { readEnv } from './env';

// Databases of their own: see "Checks" in the README.
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL ?? '';
const TEST_REDIS_URL = process.env.TEST_REDIS_URL ?? '';

// A road straight north. A degree of latitude here is 110.9 km.
const road: Road = {
  shape: [
    { lng: 76.5, lat: 31.5 },
    { lng: 76.5, lat: 31.6 },
  ],
  stops: [
    { id: 'test-end', nameEn: 'End', nameHi: 'अंत', location: { lng: 76.5, lat: 31.6 } },
    { id: 'test-start', nameEn: 'Start', nameHi: 'शुरू', location: { lng: 76.5, lat: 31.5 } },
    { id: 'test-mid', nameEn: 'Middle', nameHi: 'बीच', location: { lng: 76.5002, lat: 31.52 } },
  ],
};
const everyDay = [1, 2, 3, 4, 5, 6, 7];
const timetable: Timetable = {
  start: { code: 'TSA', en: 'A', hi: 'अ' },
  end: { code: 'TSB', en: 'B', hi: 'ब' },
  note: null,
  departures: [
    { direction: 'outbound', daysOfWeek: everyDay, times: ['08:30', '10:00'] },
    { direction: 'inbound', daysOfWeek: everyDay, times: ['09:15'] },
  ],
};

describe.skipIf(!TEST_DATABASE_URL || !TEST_REDIS_URL)('with PostgreSQL and Redis', () => {
  let app: Awaited<ReturnType<typeof buildApp>>;
  /** What the SMS provider was asked to send, newest last. */
  const texts: { phone: string; code: string }[] = [];
  beforeAll(async () => {
    const migrations = new URL('../../../packages/db/migrations', import.meta.url);
    await migrateDb(TEST_DATABASE_URL, fileURLToPath(migrations));
    app = await buildApp(
      readEnv({
        NODE_ENV: 'test',
        LOG_LEVEL: 'silent',
        DATABASE_URL: TEST_DATABASE_URL,
        REDIS_URL: TEST_REDIS_URL,
        JWT_SECRET: 'test-secret-that-is-long-enough-123',
        PHONE_SALT: 'test-salt-that-is-long-enough-12345',
        TRUST_PROXY: '1',
      }),
      { sendCode: async (phone, code) => void texts.push({ phone, code }) },
    );
  });
  beforeEach(async () => {
    await app.redis.flushdb();
  });
  afterAll(() => app?.close());

  it('is healthy', async () => {
    const response = await app.inject('/health');
    expect(response.json()).toEqual({ status: 'ok', checks: { db: 'ok', redis: 'ok' } });
  });

  describe('signing in', () => {
    const post = (url: string, payload: object, address = '10.0.0.1') =>
      app.inject({ method: 'POST', url, payload, headers: { 'x-forwarded-for': address } });
    const ask = (phone: string, address?: string) => post('/v1/auth/otp', { phone }, address);
    const verify = (phone: string, code: string) => post('/v1/auth/verify', { phone, code });
    const refresh = (refreshToken: string) => post('/v1/auth/refresh', { refreshToken });
    const answer = (response: Awaited<ReturnType<typeof post>>) =>
      `${response.statusCode} ${response.json().error?.code}`;

    /** A number nobody has used in this database. */
    const newPhone = () => `9${String(Math.random()).slice(2, 11).padEnd(9, '0')}`;
    async function signIn(phone = newPhone()) {
      expect((await ask(phone)).statusCode).toBe(204);
      const response = await verify(phone, texts.at(-1)?.code ?? '');
      expect(response.statusCode).toBe(200);
      const tokens = session.strict().parse(response.json());
      return {
        phone,
        ...tokens,
        ...app.jwt.verify<{ sub: string; exp: number }>(tokens.accessToken),
      };
    }

    it('texts a code, and gives the same account for the same number', async () => {
      const first = await signIn();
      expect(texts.at(-1)).toEqual({ phone: first.phone, code: expect.stringMatching(/^\d{6}$/) });
      expect(first.exp - Date.now() / 1000).toBeCloseTo(15 * 60, -1);
      const second = await signIn(first.phone);
      expect(second.sub).toBe(first.sub);
      // Two phones: the first one stays signed in.
      expect((await refresh(first.refreshToken)).statusCode).toBe(200);
    });

    it('keeps the number and the tokens out of the databases', async () => {
      const { phone, sub, refreshToken } = await signIn();
      await ask(phone);
      const { code } = texts.at(-1)!;
      const { users, sessions } = schema;
      const rows = [
        await app.db.select().from(users).where(eq(users.id, sub)),
        await app.db.select().from(sessions).where(eq(sessions.userId, sub)),
      ];
      const secret = refreshToken.split('.')[1]!;
      expect(JSON.stringify(rows)).not.toContain(phone);
      expect(JSON.stringify(rows)).not.toContain(secret);

      const keys = await app.redis.keys('otp*');
      const values = await app.redis.mget(keys);
      expect(keys.length).toBeGreaterThan(1);
      expect(JSON.stringify([keys, values])).not.toContain(phone);
      expect(values).not.toContain(code);
      for (const key of keys) expect(await app.redis.ttl(key)).toBeGreaterThan(0);
    });

    it('accepts each code once, and only the newest', async () => {
      const phone = newPhone();
      await ask(phone);
      const old = texts.at(-1)!.code;
      await ask(phone);
      const { code } = texts.at(-1)!;
      if (old !== code) expect(answer(await verify(phone, old))).toBe('400 wrong_code');
      const both = await Promise.all([verify(phone, code), verify(phone, code)]);
      expect(both.map(({ statusCode }) => statusCode).sort()).toEqual([200, 400]);
      expect(answer(await verify(newPhone(), code))).toBe('400 wrong_code');
    });

    it('stops guessing after 5 tries, until a new code is sent', async () => {
      const phone = newPhone();
      await ask(phone);
      const { code } = texts.at(-1)!;
      const wrong = code === '000000' ? '000001' : '000000';
      for (let n = 0; n < 5; n += 1) {
        expect(answer(await verify(phone, wrong))).toBe('400 wrong_code');
      }
      expect(answer(await verify(phone, code))).toBe('429 rate_limited');
      await signIn(phone);
    });

    it('sends 5 codes an hour to a number, wherever it is asked from', async () => {
      const phone = newPhone();
      for (let n = 0; n < 5; n += 1) {
        expect((await ask(phone, `10.0.1.${n}`)).statusCode).toBe(204);
      }
      const sent = texts.length;
      expect(answer(await ask(phone, '10.0.1.9'))).toBe('429 rate_limited');
      expect(texts).toHaveLength(sent);
      expect((await ask(newPhone(), '10.0.1.9')).statusCode).toBe(204);
    });

    it('limits one address that tries many numbers', async () => {
      for (let n = 0; n < 30; n += 1) expect((await ask(newPhone())).statusCode).toBe(204);
      expect(answer(await ask(newPhone()))).toBe('429 rate_limited');
      expect((await ask(newPhone(), '10.0.0.2')).statusCode).toBe(204);
    });

    it('changes the refresh token each time, and survives a lost answer', async () => {
      const { sub, refreshToken } = await signIn();
      const next = session.parse((await refresh(refreshToken)).json());
      expect(next.refreshToken).not.toBe(refreshToken);
      expect(app.jwt.verify<{ sub: string }>(next.accessToken).sub).toBe(sub);
      // The phone never got that answer, so it asks with the old token again.
      const again = session.parse((await refresh(refreshToken)).json());
      expect((await refresh(again.refreshToken)).statusCode).toBe(200);
    });

    it('ends the session when an older token comes back', async () => {
      const { refreshToken } = await signIn();
      const second = session.parse((await refresh(refreshToken)).json());
      const third = session.parse((await refresh(second.refreshToken)).json());
      expect(answer(await refresh(refreshToken))).toBe('401 unauthorized');
      expect(answer(await refresh(third.refreshToken))).toBe('401 unauthorized');
    });

    it('refuses tokens that are made up or too old', async () => {
      expect(answer(await refresh('nonsense'))).toBe('401 unauthorized');
      expect(answer(await refresh(`${crypto.randomUUID()}.abc`))).toBe('401 unauthorized');
      const { sub, refreshToken } = await signIn();
      await app.db
        .update(schema.sessions)
        .set({ expiresAt: new Date(Date.now() - 1000) })
        .where(eq(schema.sessions.userId, sub));
      expect(answer(await refresh(refreshToken))).toBe('401 unauthorized');
    });

    it('deletes the account and every point, and nobody else’s', async () => {
      const [me, other] = [await signIn(), await signIn()];
      const { locationPoints, users } = schema;
      for (const { sub: userId } of [me, other]) {
        await app.db.insert(locationPoints).values(
          [new Date(), new Date('2020-01-01')].map((recordedAt) => ({
            tripId: crypto.randomUUID(),
            userId,
            recordedAt,
            location: { lng: 76.5, lat: 31.5 },
            accuracyM: 8,
          })),
        );
      }
      const response = await app.inject({
        method: 'DELETE',
        url: '/v1/me',
        headers: { authorization: `Bearer ${me.accessToken}` },
      });
      expect(response.statusCode).toBe(204);
      const left = async (id: string) => [
        await app.db.$count(users, eq(users.id, id)),
        await app.db.$count(locationPoints, eq(locationPoints.userId, id)),
      ];
      expect(await left(me.sub)).toEqual([0, 0]);
      expect(await left(other.sub)).toEqual([1, 2]);
      expect(answer(await refresh(me.refreshToken))).toBe('401 unauthorized');
    });
  });

  describe('routes and stops', () => {
    const routeId = stableId('route TSA-TSB');
    const [start, middle, end] = ['start', 'mid', 'end'].map((id) => stableId(`stop test-${id}`));
    const get = (url: string) => app.inject(`/v1${url}`);
    beforeAll(() => seedRoute(app.db, road, timetable));

    it('lists routes the way the app expects them', async () => {
      const list = z.array(routeSchema.strict()).parse((await get('/routes')).json());
      const route = list.find(({ id }) => id === routeId);
      expect(route).toMatchObject({
        code: 'TSA-TSB',
        start: { en: 'A', hi: 'अ' },
        end: { en: 'B', hi: 'ब' },
        shape: road.shape,
      });
      expect(route?.stops.map(({ id }) => id)).toEqual([start, middle, end]);
      expect((await get(`/routes/${routeId}`)).json()).toEqual(route);
    });

    it('hides routes that are switched off', async () => {
      const { routes } = schema;
      const switchTo = (active: boolean) =>
        app.db.update(routes).set({ active }).where(eq(routes.id, routeId));
      await switchTo(false);
      expect((await get('/routes')).json()).not.toContainEqual(
        expect.objectContaining({ id: routeId }),
      );
      expect((await get(`/routes/${routeId}`)).statusCode).toBe(404);
      expect((await get(`/stops/${start}/arrivals`)).json()).toEqual({ scheduled: [] });
      await switchTo(true);
    });

    it('finds the stops within 2 km, nearest first', async () => {
      // 1.1 km north of the start, and 1.1 km south of the middle.
      const near = z
        .array(nearbyStop.strict())
        .parse((await get('/stops/nearby?lat=31.5101&lng=76.5')).json());
      expect(near.map(({ id }) => id)).toEqual([middle, start]);
      expect(near[1]?.distanceM).toBeCloseTo(1120, -1);
      expect((await get('/stops/nearby?lat=31.55&lng=76.5')).json()).toEqual([]);
      expect((await get('/stops/nearby?lat=31.5')).statusCode).toBe(400);
    });

    it('gives a stop its buses from both directions', async () => {
      const response = await get(`/stops/${start}/arrivals`);
      const { scheduled } = stopArrivals.strict().parse(response.json());
      expect(scheduled.map(({ direction }) => direction).sort()).toEqual([
        'inbound',
        'outbound',
        'outbound',
      ]);
      const there = scheduled.filter(({ direction }) => direction === 'outbound');
      // 08:30 and 10:00 in India.
      expect(there.map(({ time }) => time.slice(11, 16)).sort()).toEqual(['03:00', '04:30']);
      expect((await get(`/stops/${crypto.randomUUID()}/arrivals`)).statusCode).toBe(404);
      expect((await get('/stops/here/arrivals')).statusCode).toBe(400);
    });
  });

  it('seeds the stops in order, with their metres along the road', async () => {
    const { code, lengthM, departures, stops } = await seedRoute(app.db, road, timetable);
    expect({ code, departures }).toEqual({ code: 'TSA-TSB', departures: 3 });
    expect(stops.map(({ nameEn }) => nameEn)).toEqual(['Start', 'Middle', 'End']);

    const [start, middle, end] = stops;
    expect(start?.distanceAlongM).toBe(0);
    expect(middle?.distanceAlongM).toBeCloseTo(2217, -1);
    expect(middle?.offRoadM).toBe(19);
    expect(end?.distanceAlongM).toBe(lengthM);
  });

  // The app knows these two stops by id: see src/stores/mapSelection.ts and mocks/alerts.ts there.
  it('never changes the ids of the stops', () => {
    expect(stableId('stop hamirpur-bus-stand')).toBe('c1f9c8f4-aad5-8c96-81bc-b2ffd3e0fa98');
    expect(stableId('stop una-bus-stand')).toBe('0f979acb-841b-8832-8342-95baf044398c');
  });

  it('can seed again after the files change', async () => {
    const { routes, routeStops, scheduledTrips, stops } = schema;
    const idOf = async () =>
      (await app.db.select().from(routes).where(eq(routes.code, 'TSA-TSB')))[0]?.id ?? '';
    await seedRoute(app.db, road, timetable);
    const id = await idOf();

    const shorter = { ...road, stops: road.stops.filter((stop) => stop.id !== 'test-mid') };
    const [first, ...rest] = timetable.departures;
    const fewer = { ...timetable, departures: [{ ...first!, times: ['08:30'] }, ...rest] };
    await seedRoute(app.db, shorter, fewer);

    expect(await idOf()).toBe(id);
    const count = (table: typeof routeStops | typeof scheduledTrips) =>
      app.db.$count(table, eq(table.routeId, id));
    expect(await count(routeStops)).toBe(2);
    expect(await count(scheduledTrips)).toBe(2);
    expect(await app.db.$count(stops, eq(stops.nameEn, 'Middle'))).toBe(0);
  });

  it('refuses a stop that is not on the road, and changes nothing', async () => {
    const away = { id: 'test-away', nameEn: 'Away', nameHi: 'दूर' };
    const wrong = { ...road, stops: [...road.stops, { ...away, location: { lng: 77, lat: 31 } }] };
    await expect(seedRoute(app.db, wrong, timetable)).rejects.toThrow(/Away \(\d+ m\)/);
    expect(await app.db.$count(schema.stops, eq(schema.stops.nameEn, 'Away'))).toBe(0);
  });

  it('keeps each day of points in its own partition, and loses none', async () => {
    const partitionOf = async (recordedAt: Date) => {
      const userId = crypto.randomUUID();
      const location = { lng: 76.5, lat: 31.5 };
      await app.db.insert(schema.locationPoints).values({
        tripId: crypto.randomUUID(),
        userId,
        recordedAt,
        location,
        accuracyM: 8,
      });
      const [row] = await app.db.execute<{ name: string }>(
        sql`select tableoid::regclass::text as name from location_points where user_id = ${userId}`,
      );
      return row?.name;
    };
    const now = new Date();
    await app.db.execute(
      sql`select create_location_partitions((now() at time zone 'utc')::date, 2)`,
    );
    const day = now.toISOString().slice(0, 10).replaceAll('-', '');
    expect(await partitionOf(now)).toBe(`location_points_${day}`);
    expect(await partitionOf(new Date('2020-01-01'))).toBe('location_points_default');
  });

  it('has a GiST index on every geometry column', async () => {
    const rows = await app.db.execute<{ name: string }>(sql`
      select tablename || ' ' || indexname as name from pg_indexes
      where indexdef like '%USING gist%' and tablename in ('routes', 'stops', 'location_points')`);
    expect(rows.map(({ name }) => name).sort()).toEqual([
      'location_points location_points_location_idx',
      'routes routes_shape_idx',
      'stops stops_location_idx',
    ]);
  });
});
