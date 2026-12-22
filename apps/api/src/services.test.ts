import { fileURLToPath } from 'node:url';

import { migrateDb, schema } from '@devbus/db';
import {
  adminFlags,
  alertFiredKey,
  alertList,
  busKey,
  conductorPin,
  conductorVerified,
  dutyDay,
  dateOf,
  etaKey,
  impact,
  joinedTrip,
  liveKey,
  nearbyStop,
  passedKey,
  POINTS_STREAM,
  repeatingAlert,
  reportResult,
  route as routeSchema,
  routeLive,
  runOf,
  session,
  startOfDay,
  stopArrivals,
  streamPoint,
  timetable as timetableSchema,
  timetableAt,
  timetableAtStop,
  tripAlert,
  type UserRole,
  weekday,
} from '@devbus/shared';
import { eq, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import type { Road, Timetable } from '../seed/files';
import { seedRoute, stableId } from '../seed/seedRoute';

import { buildApp } from './app';
import { readEnv } from './env';
import { conductorToday } from './modules/conductor/service';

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

    it('gives a rider all their data, without tokens and without anyone else’s', async () => {
      const [me, other] = [await signIn(), await signIn()];
      const { devices, locationPoints } = schema;
      const tripId = crypto.randomUUID();
      for (const { sub: userId } of [me, other]) {
        await app.db.insert(locationPoints).values({
          tripId,
          userId,
          recordedAt: new Date(),
          location: { lng: 76.5, lat: 31.5 },
          accuracyM: 8,
        });
        await app.db
          .insert(devices)
          .values({ userId, pushToken: `ExponentPushToken[${userId}]`, platform: 'android' });
      }
      const response = await app.inject({
        method: 'GET',
        url: '/v1/me/export',
        headers: { authorization: `Bearer ${me.accessToken}` },
      });
      expect(response.statusCode).toBe(200);
      const data = response.json();
      expect(data.account.id).toBe(me.sub);
      expect(data.locationPoints).toEqual([
        expect.objectContaining({ tripId, lng: 76.5, lat: 31.5, accuracyM: 8 }),
      ]);
      expect(data.phones).toEqual([expect.objectContaining({ platform: 'android' })]);
      expect(data.signIns).toHaveLength(1);
      // Secrets stay on the server, and nothing of the other rider leaves it.
      for (const secret of [
        'ExponentPushToken',
        'phoneHash',
        'tokenHash',
        me.refreshToken,
        other.sub,
      ])
        expect(response.body).not.toContain(secret);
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

  describe('sharing a trip', () => {
    const departure = (time: string) =>
      stableId(`departure TSA-TSB outbound ${time} ${everyDay.join()}`);
    const { tripRiders, trips, users } = schema;
    beforeAll(() => seedRoute(app.db, road, timetable));
    // The seed script keeps departures that a bus has run.
    afterAll(async () => void (await app.db.delete(trips)));

    async function rider(role: UserRole = 'rider') {
      const [user] = await app.db
        .insert(users)
        .values({ phoneHash: crypto.randomUUID(), role })
        .returning({ id: users.id });
      const id = user?.id ?? '';
      const authorization = `Bearer ${app.jwt.sign({ sub: id, role })}`;
      const post = (url: string, payload?: object) =>
        app.inject({ method: 'POST', url: `/v1${url}`, payload, headers: { authorization } });
      const join = (body: object) => post('/trips/join', { mode: 'rider', ...body });
      const joined = async (body: object) => joinedTrip.parse((await join(body)).json()).tripId;
      const rides = () => app.db.select().from(tripRiders).where(eq(tripRiders.userId, id));
      return { id, post, join, joined, rides };
    }
    const point = (secondsAgo: number) => ({
      recordedAt: new Date(Date.now() - secondsAgo * 1000).toISOString(),
      lat: 31.51,
      lng: 76.5,
      accuracyM: 12,
      speed: 9,
      heading: null,
      battery: 0.8,
    });
    const stream = async () =>
      (await app.redis.xrange(POINTS_STREAM, '-', '+')).map(([, fields]) =>
        streamPoint.strict().parse(JSON.parse(fields[1] ?? '')),
      );

    it('puts riders of the same bus on the same trip, by departure or by trip', async () => {
      const [a, b] = [await rider(), await rider()];
      const tripId = await a.joined({ scheduledTripId: departure('08:30') });
      expect(await b.joined({ scheduledTripId: departure('08:30') })).toBe(tripId);
      expect(await (await rider()).joined({ tripId })).toBe(tripId);
      // Again, as after a lost answer.
      expect(await a.joined({ tripId })).toBe(tripId);
      expect(await a.rides()).toMatchObject([{ tripId, mode: 'rider', leftAt: null }]);
    });

    it('leaves the first bus when joining another, and shares again after leaving', async () => {
      const a = await rider();
      const first = await a.joined({ scheduledTripId: departure('08:30') });
      const second = await a.joined({ scheduledTripId: departure('10:00') });
      const open = async () =>
        (await a.rides()).filter(({ leftAt }) => !leftAt).map(({ tripId }) => tripId);
      expect(second).not.toBe(first);
      expect(await open()).toEqual([second]);

      expect((await a.post(`/trips/${second}/leave`)).statusCode).toBe(204);
      expect((await a.post(`/trips/${second}/leave`)).statusCode).toBe(204);
      expect(await open()).toEqual([]);
      await a.joined({ tripId: second });
      expect(await open()).toEqual([second]);
      expect(await a.rides()).toHaveLength(3);
    });

    it('refuses trips that do not exist or have ended, and riders who say they conduct', async () => {
      const a = await rider();
      const status = async (body: object) => (await a.join(body)).statusCode;
      expect(await status({ tripId: crypto.randomUUID() })).toBe(404);
      expect(await status({ scheduledTripId: crypto.randomUUID() })).toBe(404);
      expect(await status({})).toBe(400);
      expect(await status({ scheduledTripId: departure('08:30'), mode: 'conductor' })).toBe(403);

      const tripId = await a.joined({ scheduledTripId: departure('10:00') });
      const set = (values: Partial<typeof trips.$inferInsert>) =>
        app.db.update(trips).set(values).where(eq(trips.id, tripId));
      await set({ status: 'completed', endReason: 'last_stop' });
      expect(await status({ tripId })).toBe(404);
      // Nobody was sharing for a while, but the bus may still be on the road.
      await set({ status: 'completed', endReason: 'silence' });
      expect(await status({ tripId })).toBe(200);
      await set({ status: 'scheduled', endReason: null });

      const conductor = await rider('conductor');
      expect((await conductor.join({ tripId, mode: 'conductor' })).statusCode).toBe(200);
    });

    it('adds each point to the stream once', async () => {
      const a = await rider();
      const tripId = await a.joined({ scheduledTripId: departure('08:30') });
      const [first, second, third] = [point(60), point(40), point(20)];
      const send = async (points: object[]) =>
        (await a.post(`/trips/${tripId}/points`, { points })).statusCode;
      expect(await send([first, second])).toBe(204);
      expect(await send([first, second, third, third])).toBe(204);
      expect(await stream()).toEqual(
        [first, second, third].map((each) => ({ ...each, mocked: false, tripId, userId: a.id })),
      );
    });

    it('takes late points after the end, but none from afterwards or from yesterday', async () => {
      const a = await rider();
      const tripId = await a.joined({ scheduledTripId: departure('08:30') });
      await a.post(`/trips/${tripId}/leave`);
      const points = [point(30), point(-10 * 60), point(25 * 60 * 60)];
      expect((await a.post(`/trips/${tripId}/points`, { points })).statusCode).toBe(204);
      expect((await stream()).map(({ recordedAt }) => recordedAt)).toEqual([points[0]?.recordedAt]);
    });

    it('takes points of a finished trip from before its end only, and none when cancelled', async () => {
      const a = await rider();
      const tripId = await a.joined({ scheduledTripId: departure('08:30') });
      const send = async (points: object[]) =>
        (await a.post(`/trips/${tripId}/points`, { points })).statusCode;
      const set = (values: Partial<typeof trips.$inferInsert>) =>
        app.db.update(trips).set(values).where(eq(trips.id, tripId));

      const endedAt = new Date(Date.now() - 10 * 60_000);
      await set({ status: 'completed', endReason: 'last_stop', endedAt });
      const [before, after] = [point(15 * 60), point(60)];
      expect(await send([before, after])).toBe(204);
      expect((await stream()).map(({ recordedAt }) => recordedAt)).toEqual([before.recordedAt]);

      await set({ endReason: 'silence' });
      expect(await send([after])).toBe(204);
      expect(await stream()).toHaveLength(2);

      await set({ status: 'cancelled' });
      expect(await send([point(30)])).toBe(404);
      await set({ status: 'scheduled', endReason: null, endedAt: null });
    });

    it('refuses points from someone who is not on the trip', async () => {
      const tripId = await (await rider()).joined({ scheduledTripId: departure('08:30') });
      const stranger = await rider();
      const response = await stranger.post(`/trips/${tripId}/points`, { points: [point(5)] });
      expect(response.statusCode).toBe(403);
      expect(await stream()).toEqual([]);
    });

    it('limits points for each rider, not for a bus full of them behind one address', async () => {
      const [a, b] = [await rider(), await rider()];
      const tripId = await a.joined({ scheduledTripId: departure('08:30') });
      await b.joined({ tripId });
      const send = async (who: typeof a) =>
        (await who.post(`/trips/${tripId}/points`, { points: [point(5)] })).statusCode;
      for (let n = 0; n < 60; n += 1) expect(await send(a)).toBe(204);
      expect(await send(a)).toBe(429);
      expect(await send(b)).toBe(204);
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

    it('gives the whole timetable, from which the phone finds the same buses as the server', async () => {
      const { departures } = timetableSchema.strict().parse((await get('/timetable')).json());
      const ours = departures.filter((departure) => departure.routeId === routeId);
      expect(ours.map(({ direction, departTime }) => `${departTime} ${direction}`)).toEqual([
        '08:30 outbound',
        '09:15 inbound',
        '10:00 outbound',
      ]);
      expect(ours[0]).toMatchObject({ daysOfWeek: everyDay, typicalDelayS: null, delaySamples: 0 });

      const routes = z.array(routeSchema).parse((await get('/routes')).json());
      const now = Date.now();
      const fromServer = stopArrivals.parse((await get(`/stops/${middle}/arrivals`)).json());
      expect(timetableAtStop(middle!, routes, departures, now)).toEqual(
        fromServer.arrivals.map(
          ({ source: _source, confidence: _confidence, ...arrival }) => arrival,
        ),
      );
    });

    /** A live bus on today's 08:30 departure, as the location worker writes it. */
    async function liveBusToday(etas: Record<string, string>) {
      const { trips } = schema;
      const [trip] = await app.db
        .insert(trips)
        .values({ scheduledTripId: early, serviceDate: dateOf(Date.now()), status: 'live' })
        .returning({ id: trips.id });
      const tripId = trip!.id;
      await app.redis.hset(busKey(tripId), {
        route_id: routeId,
        direction: 'outbound',
        lat: 31.53,
        lng: 76.5,
        distance_along_m: 3327,
        speed: 9.5,
        heading: '',
        sharers: 2,
        trusted: 2,
        confidence: 0.7,
        updated_at: '2026-01-17T03:10:00.000Z',
        status: 'delayed',
        delay_s: 420,
      });
      await app.redis.hset(etaKey(tripId), etas);
      await app.redis.hset(passedKey(tripId), { [middle!]: '2026-01-17T03:08:00.000Z' });
      await app.redis.geoadd(liveKey(routeId), 76.5, 31.53, tripId);
      return tripId;
    }
    const early = stableId(`departure TSA-TSB outbound 08:30 ${everyDay.join()}`);
    const later = stableId(`departure TSA-TSB outbound 10:00 ${everyDay.join()}`);
    const today = (trip: { scheduledTripId: string; serviceDate: string }) =>
      trip.scheduledTripId === early && trip.serviceDate === dateOf(Date.now());

    it('gives a route its live buses and the runs nobody shares, in the order they leave', async () => {
      const live = `/routes/${routeId}/live`;
      const before = routeLive.parse((await get(live)).json()).trips;
      expect(before.length).toBeGreaterThan(0);
      expect(before.every(({ source }) => source === 'scheduled')).toBe(true);
      const leaves = before.map((trip) => (trip.source === 'scheduled' ? trip.departsAt : ''));
      expect(leaves).toEqual([...leaves].sort());

      const tripId = await liveBusToday({ [end!]: '2026-01-17T03:23:00.000Z' });
      // A bus that has just left the map.
      await app.redis.geoadd(liveKey(routeId), 76.5, 31.54, crypto.randomUUID());
      const { trips } = (await get(live)).json() as { trips: { source: string }[] };
      expect(trips.filter(({ source }) => source === 'live')).toEqual([
        {
          source: 'live',
          confidence: 'high',
          routeId,
          scheduledTripId: early,
          direction: 'outbound',
          status: 'delayed',
          fullness: null,
          breakdown: false,
          position: {
            tripId,
            lat: 31.53,
            lng: 76.5,
            heading: null,
            distanceAlong: 3327,
            speed: 9.5,
            sharers: 2,
            trusted: 2,
            confidence: 0.7,
            updatedAt: '2026-01-17T03:10:00.000Z',
          },
          etas: { [end!]: '2026-01-17T03:23:00.000Z' },
          delayS: 420,
          passedAt: { [middle!]: '2026-01-17T03:08:00.000Z' },
        },
      ]);
      // Its run of the timetable is the live bus now.
      const runs = routeLive.parse({ trips }).trips;
      expect(runs.filter((trip) => trip.source === 'scheduled' && today(trip))).toEqual([]);
      await app.db.delete(schema.trips);

      expect((await get(`/routes/${crypto.randomUUID()}/live`)).statusCode).toBe(404);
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
      expect((await get(`/stops/${start}/arrivals`)).json()).toEqual({ arrivals: [] });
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
      const { arrivals } = stopArrivals.strict().parse(response.json());
      expect(arrivals.map(({ direction }) => direction).sort()).toEqual([
        'inbound',
        'outbound',
        'outbound',
      ]);
      expect(arrivals.every(({ confidence }) => confidence === 'scheduled')).toBe(true);
      const there = arrivals.filter(({ direction }) => direction === 'outbound');
      // 08:30 and 10:00 in India.
      expect(there.map(({ time }) => time.slice(11, 16)).sort()).toEqual(['03:00', '04:30']);
      expect((await get(`/stops/${crypto.randomUUID()}/arrivals`)).statusCode).toBe(404);
      expect((await get('/stops/here/arrivals')).statusCode).toBe(400);
    });

    it('adds the usual delay to a run of the timetable', async () => {
      const { scheduledTrips } = schema;
      const usually = (typicalDelayS: number | null, delaySamples: number) =>
        app.db
          .update(scheduledTrips)
          .set({ typicalDelayS, delaySamples })
          .where(eq(scheduledTrips.id, later));
      await usually(360, 3);
      const { arrivals } = stopArrivals.parse((await get(`/stops/${start}/arrivals`)).json());
      await usually(null, 0);
      const run = arrivals.find(({ scheduledTripId }) => scheduledTripId === later);
      expect(run).toMatchObject({ source: 'scheduled', delayS: 360 });
      expect(Date.parse(run!.time) - Date.parse(run!.timetableTime)).toBe(6 * 60_000);
      expect(run?.timetableTime.slice(11, 16)).toBe('04:30');
    });

    it('puts a live bus at a stop with its predicted time, in place of its run', async () => {
      const soon = new Date(Date.now() + 10 * 60_000).toISOString();
      const tripId = await liveBusToday({ [end!]: soon });
      const at = async (stopId: string) =>
        stopArrivals.parse((await get(`/stops/${stopId}/arrivals`)).json()).arrivals;

      const coming = await at(end!);
      const [mile] = await app.db
        .select({ along: schema.routeStops.distanceAlongM })
        .from(schema.routeStops)
        .where(eq(schema.routeStops.stopId, end!));
      const planned = timetableAt(startOfDay(Date.now()), '08:30', mile!.along);
      expect(coming.filter(({ source }) => source === 'live')).toEqual([
        {
          source: 'live',
          confidence: 'high',
          tripId,
          scheduledTripId: early,
          routeId,
          direction: 'outbound',
          serviceDate: dateOf(Date.now()),
          time: soon,
          timetableTime: new Date(planned).toISOString(),
          delayS: Math.round((Date.parse(soon) - planned) / 1000),
        },
      ]);
      expect(coming.filter((arrival) => today(arrival))).toHaveLength(1);
      expect(coming.map(({ time }) => time)).toEqual(coming.map(({ time }) => time).sort());
      // It has gone by the middle stop, and is no longer coming there.
      expect((await at(middle!)).filter((arrival) => today(arrival))).toEqual([]);
      await app.db.delete(schema.trips);
    });
  });

  describe('alerts', () => {
    const routeId = stableId('route TSA-TSB');
    const [start, middle] = ['start', 'mid'].map((id) => stableId(`stop test-${id}`));
    const early = stableId(`departure TSA-TSB outbound 08:30 ${everyDay.join()}`);
    const { devices, routes, stopAlerts, trips, users } = schema;
    beforeAll(() => seedRoute(app.db, road, timetable));
    // Alerts keep their stops, which the seed tests below remove.
    afterAll(async () => {
      await app.db.delete(stopAlerts);
      await app.db.delete(trips);
    });

    async function waiter() {
      const [user] = await app.db
        .insert(users)
        .values({ phoneHash: crypto.randomUUID() })
        .returning({ id: users.id });
      const id = user!.id;
      const headers = { authorization: `Bearer ${app.jwt.sign({ sub: id, role: 'rider' })}` };
      const call = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object) =>
        app.inject({ method, url: `/v1${url}`, payload, headers });
      const list = async () =>
        alertList.strict().parse((await call('GET', '/alerts')).json()).alerts;
      return { id, call, list };
    }
    async function liveTrip() {
      const [trip] = await app.db
        .insert(trips)
        .values({ scheduledTripId: early, serviceDate: dateOf(Date.now()), status: 'live' })
        .onConflictDoUpdate({
          target: [trips.scheduledTripId, trips.serviceDate],
          set: { status: 'live', endReason: null },
        })
        .returning({ id: trips.id });
      return trip!.id;
    }

    it('sets one alert for a bus and stop, changes it, and deletes it', async () => {
      const a = await waiter();
      const tripId = await liveTrip();
      const set = (body: object) => a.call('POST', '/alerts', { tripId, stopId: middle, ...body });

      const first = tripAlert.strict().parse((await set({ minutesBefore: 5 })).json());
      expect(first).toEqual({
        kind: 'trip',
        id: expect.any(String),
        tripId,
        routeId,
        stopId: middle,
        minutesBefore: 5,
        tellIfLate: true,
        firedAt: null,
      });
      await app.db.update(stopAlerts).set({ firedAt: new Date() });
      const second = (await set({ minutesBefore: 10, tellIfLate: false })).json();
      expect(second).toMatchObject({ id: first.id, minutesBefore: 10, tellIfLate: false });
      // Set again, it goes off again.
      expect(second.firedAt).toBeNull();
      expect(await a.list()).toEqual([second]);

      expect((await a.call('DELETE', `/alerts/${first.id}`)).statusCode).toBe(204);
      expect((await a.call('DELETE', `/alerts/${first.id}`)).statusCode).toBe(204);
      expect(await a.list()).toEqual([]);
    });

    it('refuses a stop off the route, a bus that has ended, and a guest', async () => {
      const a = await waiter();
      const tripId = await liveTrip();
      const status = async (body: object) =>
        (await a.call('POST', '/alerts', { minutesBefore: 5, ...body })).statusCode;
      expect(await status({ tripId, stopId: crypto.randomUUID() })).toBe(400);
      expect(await status({ tripId: crypto.randomUUID(), stopId: middle })).toBe(404);
      expect(await status({ tripId, stopId: middle, minutesBefore: 0 })).toBe(400);
      expect(await status({ scheduledTripId: early, stopId: middle })).toBe(400);
      await app.db
        .update(trips)
        .set({ status: 'completed', endReason: 'last_stop' })
        .where(eq(trips.id, tripId));
      expect(await status({ tripId, stopId: middle })).toBe(404);

      const guest = await app.inject({ method: 'POST', url: '/v1/alerts', payload: {} });
      expect(guest.statusCode).toBe(401);
    });

    it('repeats an alert on the days asked, with the time its bus comes, and turns it off', async () => {
      const a = await waiter();
      const body = {
        scheduledTripId: early,
        stopId: middle,
        minutesBefore: 10,
        daysOfWeek: [5, 1, 1],
      };
      const created = repeatingAlert.strict().parse((await a.call('POST', '/alerts', body)).json());
      const [route] = await app.db.select().from(routes).where(eq(routes.id, routeId));
      // The middle stop is 2.2 km on: 08:33 at 35 km/h.
      expect(created).toMatchObject({ time: '08:33', daysOfWeek: [1, 5], label: route!.nameEn });
      expect(created.enabled).toBe(true);

      const off = await a.call('PATCH', `/alerts/${created.id}`, { enabled: false });
      expect(off.json()).toMatchObject({ id: created.id, enabled: false });
      expect(await a.list()).toEqual([{ ...created, enabled: false }]);

      const named = await a.call('POST', '/alerts', { ...body, label: 'To B, morning' });
      expect(named.json()).toMatchObject({ label: 'To B, morning' });

      // Nobody else sees, changes or deletes them.
      const b = await waiter();
      expect(await b.list()).toEqual([]);
      expect((await b.call('PATCH', `/alerts/${created.id}`, { enabled: true })).statusCode).toBe(
        404,
      );
      await b.call('DELETE', `/alerts/${created.id}`);
      expect(await a.list()).toHaveLength(2);
    });

    it('snoozes an alert that went off, so it can go off again for that bus', async () => {
      const a = await waiter();
      const tripId = await liveTrip();
      const { id } = (
        await a.call('POST', '/alerts', { tripId, stopId: start, minutesBefore: 5 })
      ).json();
      const fired = alertFiredKey(id, runOf(early, dateOf(Date.now())));
      await app.redis.set(fired, '1');

      const snoozed = await a.call('POST', `/alerts/${id}/snooze`, { tripId, minutes: 2 });
      expect(Date.parse(snoozed.json().snoozedUntil) - Date.now()).toBeCloseTo(2 * 60_000, -4);
      expect(await app.redis.exists(fired)).toBe(0);
      const [row] = await app.db.select().from(stopAlerts).where(eq(stopAlerts.id, id));
      expect(row?.snoozedUntil).not.toBeNull();

      const b = await waiter();
      const theirs = await b.call('POST', `/alerts/${id}/snooze`, { tripId, minutes: 2 });
      expect(theirs.statusCode).toBe(404);
    });

    it('keeps the push token of each phone, for whoever signed in on it last', async () => {
      const [a, b] = [await waiter(), await waiter()];
      const pushToken = `ExponentPushToken[${crypto.randomUUID()}]`;
      const register = (who: typeof a, lang = 'en') =>
        who.call('POST', '/devices', { pushToken, platform: 'android', lang });
      expect((await register(a)).statusCode).toBe(204);
      expect((await register(a, 'hi')).statusCode).toBe(204);
      const owners = () => app.db.select().from(devices).where(eq(devices.pushToken, pushToken));
      expect(await owners()).toMatchObject([{ userId: a.id, lang: 'hi', platform: 'android' }]);
      await register(b);
      expect(await owners()).toMatchObject([{ userId: b.id, lang: 'en' }]);
      const wrong = await a.call('POST', '/devices', {
        pushToken: 'abc',
        platform: 'android',
        lang: 'en',
      });
      expect(wrong.statusCode).toBe(400);
    });
  });

  describe('conductors', () => {
    const routeId = stableId('route TSA-TSB');
    const departure = (direction: string, time: string) =>
      stableId(`departure TSA-TSB ${direction} ${time} ${everyDay.join()}`);
    const { conductorPins, conductors, stopAlerts, tripRiders, trips, users } = schema;
    beforeAll(() => seedRoute(app.db, road, timetable));
    afterAll(async () => {
      await app.db.delete(stopAlerts);
      await app.db.delete(trips);
    });

    async function person(role: UserRole = 'rider') {
      const [user] = await app.db
        .insert(users)
        .values({ phoneHash: crypto.randomUUID(), role })
        .returning({ id: users.id });
      const id = user!.id;
      let token = app.jwt.sign({ sub: id, role });
      const call = (method: 'GET' | 'POST', url: string, payload?: object) =>
        app.inject({
          method,
          url: `/v1${url}`,
          payload,
          headers: { authorization: `Bearer ${token}` },
        });
      return { id, call, useToken: (next: string) => void (token = next) };
    }
    async function newPin(validDays?: number) {
      const admin = await person('admin');
      const response = await admin.call('POST', '/admin/conductor-pins', {
        depot: 'Hamirpur depot',
        validDays,
      });
      expect(response.statusCode).toBe(201);
      return conductorPin.strict().parse(response.json());
    }
    const roleIn = (token: string) => app.jwt.decode<{ role: UserRole }>(token)?.role;

    it('lets admins alone create depot PINs, each one different', async () => {
      const { pin, depot, expiresAt } = await newPin();
      expect(pin).toMatch(/^\d{4}$/);
      expect(depot).toBe('Hamirpur depot');
      expect(Date.parse(expiresAt) - Date.now()).toBeCloseTo(30 * 24 * 3600_000, -5);
      const saved = await app.db.select().from(conductorPins);
      expect(saved.some((row) => row.pinHash.includes(pin))).toBe(false);

      const rider = await person();
      const refused = await rider.call('POST', '/admin/conductor-pins', { depot: 'Mine' });
      expect(refused.statusCode).toBe(403);
      const admin = await person('admin');
      const bad = await admin.call('POST', '/admin/conductor-pins', { depot: '', validDays: 365 });
      expect(bad.statusCode).toBe(400);

      const pins = await Promise.all([1, 2, 3, 4, 5].map(() => newPin()));
      expect(new Set(pins.map(({ pin: each }) => each)).size).toBe(5);
    });

    it('makes a rider a conductor of their route, who then starts with more trust', async () => {
      const { pin } = await newPin();
      const rider = await person();
      const wrong = String((Number(pin) + 1) % 10_000).padStart(4, '0');
      const refused = await rider.call('POST', '/conductor/verify', { pin: wrong, routeId });
      expect(refused.statusCode).toBe(400);
      expect(refused.json().error.code).toBe('wrong_code');
      expect((await rider.call('GET', '/conductor/today')).statusCode).toBe(403);

      const verified = await rider.call('POST', '/conductor/verify', { pin, routeId });
      expect(verified.statusCode).toBe(200);
      const { accessToken } = conductorVerified.strict().parse(verified.json());
      expect(roleIn(accessToken)).toBe('conductor');
      const [saved] = await app.db.select().from(users).where(eq(users.id, rider.id));
      expect(saved?.role).toBe('conductor');
      expect(
        await app.db.select().from(conductors).where(eq(conductors.userId, rider.id)),
      ).toMatchObject([{ routeId }]);

      rider.useToken(accessToken);
      const joined = await rider.call('POST', '/trips/join', {
        scheduledTripId: departure('outbound', '08:30'),
        mode: 'conductor',
      });
      expect(joined.statusCode).toBe(200);
      const [riding] = await app.db
        .select()
        .from(tripRiders)
        .where(eq(tripRiders.userId, rider.id));
      expect(riding).toMatchObject({ mode: 'conductor', trustScore: 0.8 });

      // An admin who verifies stays an admin.
      const admin = await person('admin');
      const again = await admin.call('POST', '/conductor/verify', { pin, routeId });
      expect(roleIn(conductorVerified.parse(again.json()).accessToken)).toBe('admin');
    });

    it('refuses old and taken back PINs, and stops guessing after 5 tries', async () => {
      const old = await newPin();
      await app.db.update(conductorPins).set({ expiresAt: new Date(Date.now() - 1000) });
      const rider = await person();
      const verify = (pin: string, route = routeId) =>
        rider.call('POST', '/conductor/verify', { pin, routeId: route });
      expect((await verify(old.pin)).statusCode).toBe(400);

      // Every try counts, a right PIN too: the old one, three guesses and a route that is not there.
      const { pin } = await newPin();
      for (const guess of ['0000', '0001', '0002'].map((each) => (each === pin ? '0003' : each))) {
        expect((await verify(guess)).statusCode).toBe(400);
      }
      expect((await verify(pin, crypto.randomUUID())).statusCode).toBe(404);
      expect((await verify(pin)).statusCode).toBe(429);
      await app.redis.flushdb();
      expect((await verify(pin)).statusCode).toBe(200);
    });

    it("lists today's departures of the route: done, live and next", async () => {
      const { pin } = await newPin();
      const conductor = await person();
      await conductor.call('POST', '/conductor/verify', { pin, routeId });
      const waiter = await person();
      const serviceDate = dateOf(Date.now());
      const [early] = await app.db
        .insert(trips)
        .values({ scheduledTripId: departure('outbound', '08:30'), serviceDate })
        .onConflictDoUpdate({
          target: [trips.scheduledTripId, trips.serviceDate],
          set: { status: 'completed' },
        })
        .returning({ id: trips.id });
      await app.db.update(trips).set({ status: 'completed' }).where(eq(trips.id, early!.id));
      await app.db
        .insert(trips)
        .values({ scheduledTripId: departure('outbound', '10:00'), serviceDate, status: 'live' })
        .onConflictDoUpdate({
          target: [trips.scheduledTripId, trips.serviceDate],
          set: { status: 'live' },
        });
      await app.db
        .insert(tripRiders)
        .values({ tripId: early!.id, userId: conductor.id, mode: 'conductor', trustScore: 0.8 });
      const [middle] = await app.db.select({ id: schema.stops.id }).from(schema.stops).limit(1);
      await app.db
        .insert(stopAlerts)
        .values({ userId: waiter.id, tripId: early!.id, stopId: middle!.id, minutesBefore: 5 });

      const at = (clock: number) => startOfDay(Date.now()) + clock * 3600_000;
      const statuses = async (now: number) =>
        (await conductorToday(app.db, conductor.id, now)).trips.map(
          ({ direction, departTime, status }) => `${departTime} ${direction} ${status}`,
        );
      expect(await statuses(at(9))).toEqual([
        '08:30 outbound done',
        '09:15 inbound next',
        '10:00 outbound live',
      ]);
      // Nobody shared the 09:15, which should long have arrived.
      expect(await statuses(at(11))).toEqual([
        '08:30 outbound done',
        '09:15 inbound done',
        '10:00 outbound live',
      ]);

      const today = dutyDay
        .strict()
        .parse((await conductor.call('GET', '/conductor/today')).json());
      expect(today.peopleToday).toBe(1);
      expect(today.trips).toHaveLength(3);
    });
  });

  describe('reports', () => {
    const routeId = stableId('route TSA-TSB');
    const [middle, end] = ['mid', 'end'].map((id) => stableId(`stop test-${id}`));
    const early = stableId(`departure TSA-TSB outbound 08:30 ${everyDay.join()}`);
    const { reports, stopAlerts, tripRiders, trips, users } = schema;
    beforeAll(() => seedRoute(app.db, road, timetable));
    afterEach(async () => {
      await app.db.delete(stopAlerts);
      await app.db.delete(trips);
    });

    /** Someone signed in. trust: the score of an earlier ride, which makes them trusted or not. */
    async function person(trust?: number) {
      const [user] = await app.db
        .insert(users)
        .values({ phoneHash: crypto.randomUUID() })
        .returning({ id: users.id });
      const id = user!.id;
      if (trust !== undefined) {
        const [before] = await app.db
          .insert(trips)
          .values({ scheduledTripId: early!, serviceDate: '2026-01-01', status: 'completed' })
          .onConflictDoUpdate({
            target: [trips.scheduledTripId, trips.serviceDate],
            set: { status: 'completed' },
          })
          .returning({ id: trips.id });
        await app.db
          .insert(tripRiders)
          .values({ tripId: before!.id, userId: id, mode: 'rider', trustScore: trust });
      }
      const authorization = `Bearer ${app.jwt.sign({ sub: id, role: 'rider' })}`;
      const report = (payload: object) =>
        app.inject({ method: 'POST', url: '/v1/reports', payload, headers: { authorization } });
      return { id, report };
    }

    /** Today's 08:30 on the map, past Middle and on its way to End. */
    async function liveBus() {
      const [trip] = await app.db
        .insert(trips)
        .values({ scheduledTripId: early!, serviceDate: dateOf(Date.now()), status: 'live' })
        .returning({ id: trips.id });
      const tripId = trip!.id;
      await app.redis.hset(busKey(tripId), {
        route_id: routeId,
        direction: 'outbound',
        lat: 31.53,
        lng: 76.5,
        distance_along_m: 3327,
        speed: 9.5,
        heading: '',
        sharers: 1,
        trusted: 1,
        confidence: 0.7,
        updated_at: new Date().toISOString(),
      });
      await app.redis.hset(etaKey(tripId), {
        [end!]: new Date(Date.now() + 600_000).toISOString(),
      });
      await app.redis.geoadd(liveKey(routeId), 76.5, 31.53, tripId);
      return tripId;
    }
    const liveBuses = async () =>
      routeLive
        .parse((await app.inject(`/v1/routes/${routeId}/live`)).json())
        .trips.flatMap((trip) => (trip.source === 'live' ? [trip] : []));
    /** The events the API sends to phones through Redis, by name. */
    async function heard() {
      const listener = app.redis.duplicate({ enableOfflineQueue: true, lazyConnect: false });
      const names: string[] = [];
      listener.on('pmessageBuffer', (_pattern, _channel, message: Buffer) => {
        const text = message.toString('latin1');
        names.push(...['trip.report', 'trip.status'].filter((name) => text.includes(name)));
      });
      await listener.psubscribe('socket.io#*');
      return {
        names: async () => {
          await new Promise((resolve) => setTimeout(resolve, 100));
          return names;
        },
        stop: () => listener.disconnect(),
      };
    }

    it('tells the stops ahead how full a bus is and that it broke down', async () => {
      const tripId = await liveBus();
      const reporter = await person();
      const [ahead, behind] = [await person(), await person()];
      await app.db.insert(stopAlerts).values([
        { userId: ahead.id, tripId, stopId: end!, minutesBefore: 5 },
        { userId: behind.id, tripId, stopId: middle!, minutesBefore: 5 },
        // Telling yourself does not count.
        { userId: reporter.id, tripId, stopId: end!, minutesBefore: 5 },
      ]);
      const events = await heard();

      const crowded = await reporter.report({ tripId, type: 'crowded', fullness: 'standing' });
      expect(crowded.statusCode).toBe(201);
      expect(reportResult.strict().parse(crowded.json())).toEqual({
        waitingAhead: 1,
        cancelled: false,
      });
      const breakdown = await reporter.report({ tripId, type: 'breakdown', fullness: null });
      expect(breakdown.json()).toEqual({ waitingAhead: 1, cancelled: false });
      expect(await events.names()).toEqual(['trip.report', 'trip.report']);
      events.stop();
      expect(await liveBuses()).toMatchObject([{ fullness: 'standing', breakdown: true }]);

      const unsaid = await reporter.report({ tripId, type: 'crowded', fullness: null });
      expect(unsaid.statusCode).toBe(400);
      const unknown = await reporter.report({
        tripId: crypto.randomUUID(),
        type: 'breakdown',
        fullness: null,
      });
      expect(unknown.statusCode).toBe(404);
      // Saved without a fullness, whatever the phone sent.
      await reporter.report({ tripId, type: 'breakdown', fullness: 'packed' });
      const saved = await app.db.select().from(reports).where(eq(reports.tripId, tripId));
      expect(saved.map(({ type, fullness }) => `${type} ${fullness}`).sort()).toEqual([
        'breakdown null',
        'breakdown null',
        'crowded standing',
      ]);
    });

    it('cancels a trip once two trusted riders say so, and takes it off the map', async () => {
      const tripId = await liveBus();
      const onBoard = await person();
      await app.db
        .insert(tripRiders)
        .values({ tripId, userId: onBoard.id, mode: 'rider', trustScore: 0.5 });
      const cancelled = { tripId, type: 'cancelled', fullness: null };
      const [first, untrusted, newcomer, second] = [
        await person(0.5),
        await person(0.2),
        await person(),
        await person(0.9),
      ];

      for (const someone of [first, first, untrusted, newcomer]) {
        expect((await someone.report(cancelled)).json()).toMatchObject({ cancelled: false });
      }
      expect(await liveBuses()).toHaveLength(1);

      const events = await heard();
      const last = await second.report(cancelled);
      expect(last.statusCode).toBe(201);
      expect(last.json()).toMatchObject({ cancelled: true });
      expect(await events.names()).toEqual(['trip.status']);
      events.stop();
      const [trip] = await app.db.select().from(trips).where(eq(trips.id, tripId));
      expect(trip).toMatchObject({ status: 'cancelled', endReason: null });
      const [ride] = await app.db.select().from(tripRiders).where(eq(tripRiders.tripId, tripId));
      expect(ride?.leftAt).toBeInstanceOf(Date);
      expect(await liveBuses()).toEqual([]);
      expect(await app.redis.exists(busKey(tripId), etaKey(tripId))).toBe(0);

      // Saying it again is fine; anything else about it is too late.
      expect((await newcomer.report(cancelled)).json()).toMatchObject({ cancelled: true });
      const late = await first.report({ tripId, type: 'crowded', fullness: 'packed' });
      expect(late.statusCode).toBe(404);
    });

    it('takes a rider off a bus that is not theirs, and limits how often anyone reports', async () => {
      const tripId = await liveBus();
      const lost = await person();
      await app.db
        .insert(tripRiders)
        .values({ tripId, userId: lost.id, mode: 'rider', trustScore: 0.5 });
      const wrong = await lost.report({ tripId, type: 'wrong_bus', fullness: null });
      expect(wrong.statusCode).toBe(201);
      const [ride] = await app.db.select().from(tripRiders).where(eq(tripRiders.userId, lost.id));
      expect(ride?.leftAt).toBeInstanceOf(Date);

      const busy = await person();
      const crowded = { tripId, type: 'crowded', fullness: 'packed' };
      const codes = [];
      for (let n = 0; n < 11; n += 1) codes.push((await busy.report(crowded)).statusCode);
      expect(codes.filter((code) => code === 201)).toHaveLength(10);
      expect(codes.at(-1)).toBe(429);
      // Someone else on the same bus still can.
      expect((await lost.report(crowded)).statusCode).toBe(201);
    });
  });

  describe('trust and flags', () => {
    const early = stableId(`departure TSA-TSB outbound 08:30 ${everyDay.join()}`);
    const { riderFlags, tripRiders, trips, users } = schema;
    beforeAll(() => seedRoute(app.db, road, timetable));
    afterEach(async () => {
      await app.db.delete(trips);
    });

    async function person(role: UserRole = 'rider', trustScore?: number) {
      const [user] = await app.db
        .insert(users)
        .values({ phoneHash: crypto.randomUUID(), role, trustScore })
        .returning({ id: users.id });
      const id = user!.id;
      const authorization = `Bearer ${app.jwt.sign({ sub: id, role })}`;
      const call = (method: 'GET' | 'POST', url: string, payload?: object) =>
        app.inject({ method, url: `/v1${url}`, payload, headers: { authorization } });
      return { id, call };
    }
    async function rideToday(userId: string) {
      const [trip] = await app.db
        .insert(trips)
        .values({ scheduledTripId: early!, serviceDate: dateOf(Date.now()), status: 'live' })
        .onConflictDoUpdate({
          target: [trips.scheduledTripId, trips.serviceDate],
          set: { status: 'live' },
        })
        .returning({ id: trips.id });
      await app.db
        .insert(tripRiders)
        .values({ tripId: trip!.id, userId, mode: 'rider', trustScore: 0.5 });
      return trip!.id;
    }

    it('starts each ride with the trust the rider has earned', async () => {
      const doubted = await person('rider', 0.3);
      const joined = await doubted.call('POST', '/trips/join', {
        scheduledTripId: early,
        mode: 'rider',
      });
      expect(joined.statusCode).toBe(200);
      const [ride] = await app.db
        .select()
        .from(tripRiders)
        .where(eq(tripRiders.userId, doubted.id));
      expect(ride?.trustScore).toBeCloseTo(0.3);
      const [fresh] = await app.db
        .select()
        .from(users)
        .where(eq(users.id, (await person()).id));
      expect(fresh?.trustScore).toBe(0.5);
    });

    it('takes the answer to "Are you on this bus?"; no takes the rider off it', async () => {
      const [yes, no, unasked] = [await person(), await person(), await person()];
      const tripId = await rideToday(yes.id);
      await rideToday(no.id);
      await rideToday(unasked.id);
      await app.db.insert(riderFlags).values([
        { tripId, userId: yes.id, reason: 'off_bus' },
        { tripId, userId: no.id, reason: 'off_bus' },
      ]);

      const answer = (who: typeof yes, body: object) =>
        who.call('POST', `/trips/${tripId}/on-bus`, body);
      expect((await answer(yes, { onBus: true })).statusCode).toBe(204);
      expect((await answer(no, { onBus: false })).statusCode).toBe(204);
      expect((await answer(unasked, { onBus: true })).statusCode).toBe(404);
      expect((await answer(yes, { onBus: 'yes' })).statusCode).toBe(400);

      const flags = await app.db.select().from(riderFlags).where(eq(riderFlags.tripId, tripId));
      const said = Object.fromEntries(flags.map(({ userId, saidOnBus }) => [userId, saidOnBus]));
      expect(said).toEqual({ [yes.id]: true, [no.id]: false });
      const rides = await app.db.select().from(tripRiders).where(eq(tripRiders.tripId, tripId));
      const left = Object.fromEntries(rides.map(({ userId, leftAt }) => [userId, leftAt !== null]));
      expect(left).toEqual({ [yes.id]: false, [no.id]: true, [unasked.id]: false });
    });

    it('lists flagged trips and riders, for admins alone', async () => {
      const [faker, lost] = [await person('rider', 0.2), await person('rider', 0.4)];
      const tripId = await rideToday(faker.id);
      await rideToday(lost.id);
      await app.db.insert(riderFlags).values([
        { tripId, userId: faker.id, reason: 'mock_location' },
        { tripId, userId: faker.id, reason: 'off_bus', saidOnBus: true },
        { tripId, userId: lost.id, reason: 'off_bus', saidOnBus: false },
      ]);

      expect((await faker.call('GET', '/admin/flags')).statusCode).toBe(403);
      const admin = await person('admin');
      const flags = adminFlags.strict().parse((await admin.call('GET', '/admin/flags')).json());
      expect(flags.trips).toMatchObject([
        {
          tripId,
          routeCode: 'TSA-TSB',
          direction: 'outbound',
          departTime: '08:30',
          status: 'live',
          flaggedRiders: 2,
          mockLocation: 1,
          offBus: 2,
        },
      ]);
      const byUser = Object.fromEntries(flags.users.map((user) => [user.userId, user]));
      expect(byUser[faker.id]).toMatchObject({ mockLocation: 1, offBus: 1, saidOnBus: 1 });
      expect(byUser[faker.id]?.trustScore).toBeCloseTo(0.2);
      expect(byUser[lost.id]).toMatchObject({ mockLocation: 0, offBus: 1, saidNotOnBus: 1 });
    });
  });

  describe('impact', () => {
    const early = stableId(`departure TSA-TSB outbound 08:30 ${everyDay.join()}`);
    const middle = stableId('stop test-mid');
    const { stopAlerts, tripRiders, trips, tripViews, users } = schema;
    beforeAll(() => seedRoute(app.db, road, timetable));
    afterEach(async () => {
      // Repeating alerts belong to the departure, so outlive its trips.
      await app.db.delete(stopAlerts);
      await app.db.delete(trips);
    });

    async function person() {
      const [user] = await app.db
        .insert(users)
        .values({ phoneHash: crypto.randomUUID() })
        .returning({ id: users.id });
      const id = user!.id;
      const authorization = `Bearer ${app.jwt.sign({ sub: id, role: 'rider' })}`;
      const call = (method: 'GET' | 'POST', url: string, payload?: object) =>
        app.inject({ method, url: `/v1${url}`, payload, headers: { authorization } });
      return { id, call };
    }
    /** Shares the 08:30 for `minutes`, until now. */
    async function share(rider: Awaited<ReturnType<typeof person>>, minutes: number) {
      const joined = await rider.call('POST', '/trips/join', {
        scheduledTripId: early,
        mode: 'rider',
      });
      const { tripId } = joinedTrip.parse(joined.json());
      // On the map, so watched, from its first point.
      await app.db.update(trips).set({ status: 'live' }).where(eq(trips.id, tripId));
      await app.db
        .update(tripRiders)
        .set({ joinedAt: new Date(Date.now() - minutes * 60_000) })
        .where(eq(tripRiders.userId, rider.id));
      return tripId;
    }
    const helped = async (userId: string) =>
      (await app.db.select().from(tripRiders).where(eq(tripRiders.userId, userId)))[0]
        ?.peopleHelped;

    it('counts the people who watched the bus or waited for it while it was shared', async () => {
      const sharer = await person();
      const tripId = await share(sharer, 20);
      const [watcher, waiter, daily, off, before, gone] = await Promise.all(
        Array.from({ length: 6 }, person),
      );
      const view = (who: typeof sharer) => who.call('POST', `/trips/${tripId}/views`);
      expect((await view(watcher!)).statusCode).toBe(204);
      // Twice in a minute is one view, and twice one person is still one.
      expect((await view(watcher!)).statusCode).toBe(204);
      await view(sharer);
      const today = weekday(Date.now());
      await app.db.insert(stopAlerts).values([
        { userId: waiter!.id, tripId, stopId: middle, minutesBefore: 5 },
        { userId: watcher!.id, tripId, stopId: middle, minutesBefore: 5 },
        {
          userId: daily!.id,
          scheduledTripId: early,
          stopId: middle,
          minutesBefore: 5,
          daysOfWeek: [today],
        },
        // Switched off, or not for today.
        {
          userId: off!.id,
          scheduledTripId: early,
          stopId: middle,
          minutesBefore: 5,
          daysOfWeek: [today],
          enabled: false,
        },
        {
          userId: gone!.id,
          scheduledTripId: early,
          stopId: middle,
          minutesBefore: 5,
          daysOfWeek: [(today % 7) + 1],
        },
      ]);
      // Before the rider shared it.
      await app.db
        .insert(tripViews)
        .values({ tripId, userId: before!.id, viewedAt: new Date(Date.now() - 60 * 60_000) });
      expect(await app.db.$count(tripViews, eq(tripViews.tripId, tripId))).toBe(3);

      expect(await helped(sharer.id)).toBeNull();
      expect((await sharer.call('POST', `/trips/${tripId}/leave`)).statusCode).toBe(204);
      expect(await helped(sharer.id)).toBe(3);
    });

    it('answers trips shared, people helped, streak and badges', async () => {
      const sharer = await person();
      const viewer = await person();
      const tripId = await share(sharer, 30);
      await viewer.call('POST', `/trips/${tripId}/views`);
      // Ended another way than leaving, as by a report: GET /me/impact counts the people then.
      await app.db
        .update(tripRiders)
        .set({ leftAt: new Date() })
        .where(eq(tripRiders.tripId, tripId));

      const answer = impact.strict().parse((await sharer.call('GET', '/me/impact')).json());
      expect(answer).toEqual({
        peopleHelped: 1,
        tripsShared: 1,
        streakDays: 1,
        sharedDates: [dateOf(Date.now() - 30 * 60_000)],
        badges: expect.arrayContaining(['first_ride']),
        lastTrip: {
          tripId,
          routeId: expect.any(String),
          direction: 'outbound',
          peopleHelped: 1,
          newBadges: expect.arrayContaining(['first_ride']),
        },
      });
    });

    it('leaves out a ride too short to be a trip', async () => {
      const sharer = await person();
      const tripId = await share(sharer, 1);
      await sharer.call('POST', `/trips/${tripId}/leave`);
      const answer = impact.parse((await sharer.call('GET', '/me/impact')).json());
      expect(answer).toMatchObject({ tripsShared: 0, badges: [], lastTrip: null });
    });

    it('takes views of live trips alone, from signed-in people', async () => {
      const sharer = await person();
      const tripId = await share(sharer, 5);
      expect(
        (await app.inject({ method: 'POST', url: `/v1/trips/${tripId}/views` })).statusCode,
      ).toBe(401);
      const viewer = await person();
      const missing = await viewer.call('POST', `/trips/${crypto.randomUUID()}/views`);
      expect(missing.statusCode).toBe(404);
      await app.db.update(trips).set({ status: 'completed' }).where(eq(trips.id, tripId));
      expect((await viewer.call('POST', `/trips/${tripId}/views`)).statusCode).toBe(204);
      expect(await app.db.$count(tripViews, eq(tripViews.tripId, tripId))).toBe(0);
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
