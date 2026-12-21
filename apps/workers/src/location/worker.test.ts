import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { createDb, migrateDb, schema } from '@devbus/db';
import {
  busKey,
  busState,
  DAY_MS,
  dateOf,
  etaKey,
  liveKey,
  OFF_BUS_CHANNEL,
  passedKey,
  POINTS_STREAM,
  type Direction,
  type StreamPoint,
} from '@devbus/shared';
import { and, eq, sql } from 'drizzle-orm';
import { Redis } from 'ioredis';
import { pino } from 'pino';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { roadFile, timetableFile } from '../../../api/seed/files';
import { seedRoute, stableId } from '../../../api/seed/seedRoute';
import { checkBus } from '../alerts/check';
import { askOnBus } from '../alerts/onBus';
import type { Push } from '../alerts/push';
import { cleanPoints } from '../cleanup';
import { learnIfDue } from '../eta';
import { createHistory } from '../eta/history';

import { locationWorker } from './index';
import type { Sample } from './fixtures/simulate';
import { matchPoints, placeOnRoad, stopsOf } from './match';
import { endSilentTrips, processEntries, type Context, type Entry } from './process';
import type { Update } from './publisher';

const {
  devices,
  etaAccuracy,
  etaPredictions,
  locationPoints,
  riderFlags,
  stopAlerts,
  stopPasses,
  tripRiders,
  trips,
  tripViews,
  users,
} = schema;

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL ?? '';
const TEST_REDIS_URL = process.env.TEST_REDIS_URL ?? '';

const readJson = (file: string) =>
  JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8')) as unknown;
const recording = readJson('fixtures/una-trip.json') as Sample[];
const road = roadFile.parse(readJson('../../../api/seed/hamirpur-una.geojson'));
const timetable = timetableFile.parse(readJson('../../../api/seed/hamirpur-una.timetable.json'));
const routeId = stableId('route HMR-UNA');

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const START = Date.parse('2026-01-17T04:00:00Z');

/** Databases of their own, as the tests of the API run at the same time. */
async function ownDatabases() {
  const url = new URL(TEST_DATABASE_URL);
  const name = `${url.pathname.slice(1)}_workers`;
  const admin = createDb(TEST_DATABASE_URL);
  const found = await admin.db.execute(sql`select 1 from pg_database where datname = ${name}`);
  if (found.length === 0) await admin.db.execute(sql`create database ${sql.identifier(name)}`);
  await admin.close();
  url.pathname = `/${name}`;
  const redisUrl = new URL(TEST_REDIS_URL);
  redisUrl.pathname = '/2';
  return { databaseUrl: url.href, redisUrl: redisUrl.href };
}

describe.skipIf(!TEST_DATABASE_URL || !TEST_REDIS_URL)('with PostgreSQL and Redis', () => {
  let context: Context;
  /** What phones were told. */
  let told: Update[] = [];
  let close: () => Promise<void>;
  beforeAll(async () => {
    const { databaseUrl, redisUrl } = await ownDatabases();
    const migrations = new URL('../../../../packages/db/migrations', import.meta.url);
    await migrateDb(databaseUrl, fileURLToPath(migrations));
    const database = createDb(databaseUrl);
    close = database.close;
    const redis = new Redis(redisUrl);
    context = {
      db: database.db,
      redis,
      log: pino({ level: 'silent' }),
      publisher: { update: (update) => void told.push(update), stop: async () => undefined },
      history: createHistory(database.db),
    };
    await context.db.delete(trips);
    await seedRoute(context.db, road, timetable);
  });
  beforeEach(async () => {
    told = [];
    await context.redis.flushdb();
    await context.db.delete(trips);
    await context.db.delete(locationPoints);
    await context.db.delete(etaAccuracy);
    await context.db.delete(schema.segmentTimes);
    await context.db.update(schema.scheduledTrips).set({ typicalDelayS: null, delaySamples: 0 });
  });
  afterAll(async () => {
    context?.redis.disconnect();
    await close?.();
  });

  async function newTrip(direction: Direction = 'outbound', departTime?: string) {
    const { scheduledTrips } = schema;
    const [departure] = await context.db
      .select({ id: scheduledTrips.id })
      .from(scheduledTrips)
      .where(
        and(
          eq(scheduledTrips.direction, direction),
          departTime ? eq(scheduledTrips.departTime, departTime) : undefined,
        ),
      )
      .limit(1);
    const [trip] = await context.db
      .insert(trips)
      .values({ scheduledTripId: departure!.id, serviceDate: '2026-01-17' })
      .returning({ id: trips.id });
    return trip!.id;
  }
  async function newRider(tripId: string, trustScore = 0.5) {
    const [user] = await context.db
      .insert(users)
      .values({ phoneHash: randomUUID() })
      .returning({ id: users.id });
    await context.db
      .insert(tripRiders)
      .values({ tripId, userId: user!.id, mode: 'rider', trustScore });
    return user!.id;
  }

  const entry = (point: object, receivedAt: number, n = 0): Entry => [
    `${receivedAt}-${n}`,
    ['point', JSON.stringify(point)],
  ];
  const point = (
    tripId: string,
    userId: string,
    sample: Pick<Sample, 'at' | 'lat' | 'lng' | 'accuracyM' | 'speed'>,
  ): StreamPoint => ({
    tripId,
    userId,
    recordedAt: new Date(START + sample.at * SECOND).toISOString(),
    lat: sample.lat,
    lng: sample.lng,
    accuracyM: sample.accuracyM,
    speed: sample.speed,
    heading: null,
    battery: null,
    mocked: false,
  });
  /** A point on the road, `at` seconds after the start. */
  async function onRoad(tripId: string, userId: string, at: number, along: number) {
    const [place] = await placeOnRoad(context.db, [{ routeId, direction: 'outbound', along }]);
    return point(tripId, userId, { at, ...place!, accuracyM: 8, speed: 10 });
  }
  /** Handles points that arrive the moment they are recorded. */
  async function send(...points: StreamPoint[]) {
    const now = Math.max(...points.map(({ recordedAt }) => Date.parse(recordedAt)));
    const entries = points.map((each, n) => entry(each, now, n));
    await processEntries(context, entries, now);
  }

  const busOf = async (tripId: string) => {
    const hash = await context.redis.hgetall(busKey(tripId));
    return Object.keys(hash).length > 0 ? busState.parse(hash) : undefined;
  };
  const tripOf = async (tripId: string) =>
    (await context.db.select().from(trips).where(eq(trips.id, tripId)))[0]!;
  /** "live", "completed", or "position" for an update that only moves the bus. */
  const toldOf = () =>
    told.map(({ status, now }) => `${status ?? ''}${now ? ' position' : ''}`.trim());
  const onMap = () => context.redis.zrange(liveKey(routeId), 0, -1);
  const trustOf = async (userId: string) =>
    (await context.db.select().from(users).where(eq(users.id, userId)))[0]!.trustScore;

  it('finds the place of every recorded point on the road', async () => {
    const tripId = await newTrip();
    const userId = await newRider(tripId);
    const placed = await matchPoints(
      context.db,
      recording.map((sample) => ({ point: point(tripId, userId, sample), receivedAt: Infinity })),
    );
    expect(placed).toHaveLength(recording.length);
    placed.forEach(({ along, off }, n) => {
      const { along: truth, accuracyM, expect: expected } = recording[n]!;
      if (expected === 'offRoad') return expect(off).toBeGreaterThan(80);
      expect(off).toBeLessThan(80);
      // Round a bend the closest piece of road can be a little ahead or behind.
      if (expected === 'ok') expect(Math.abs(along - truth)).toBeLessThan(accuracyM * 2 + 15);
    });
  });

  it('measures the road like the stops, and finds its way back', async () => {
    const tripId = await newTrip();
    const userId = await newRider(tripId);
    const stops = await context.db
      .select({
        metres: schema.routeStops.distanceAlongM,
        location: schema.stops.location,
      })
      .from(schema.routeStops)
      .innerJoin(schema.stops, eq(schema.stops.id, schema.routeStops.stopId))
      .where(eq(schema.routeStops.routeId, routeId));
    const sample = { at: 0, accuracyM: 8, speed: 0 };
    const placed = await matchPoints(
      context.db,
      stops.map(({ location }) => ({
        point: point(tripId, userId, { ...sample, ...location }),
        receivedAt: Infinity,
      })),
    );
    placed.forEach(({ along }, n) => expect(Math.round(along)).toBe(stops[n]!.metres));

    const metres = [0, 12_345, 40_000];
    const places = await placeOnRoad(
      context.db,
      metres.map((along) => ({ routeId, direction: 'outbound' as const, along })),
    );
    const back = await matchPoints(
      context.db,
      places.map((place) => ({
        point: point(tripId, userId, { ...sample, ...place }),
        receivedAt: Infinity,
      })),
    );
    back.forEach(({ along }, n) => expect(Math.abs(along - metres[n]!)).toBeLessThan(2));
  });

  it('faces the way the bus drives', async () => {
    const along = 12_000;
    const [there, back] = await placeOnRoad(context.db, [
      { routeId, direction: 'outbound', along },
      { routeId, direction: 'inbound', along },
    ]);
    expect(Math.abs((there!.heading ?? 0) - (back!.heading ?? 0))).toBeCloseTo(180, 0);
  });

  it(
    'follows the recorded trip from its first point to its last stop',
    { timeout: 60_000 },
    async () => {
      const tripId = await newTrip();
      const riders = { anil: await newRider(tripId), meera: await newRider(tripId) };
      // Someone has the bus open in the app 20 minutes in, so both riders helped one person.
      await context.db
        .update(tripRiders)
        .set({ joinedAt: new Date(START) })
        .where(eq(tripRiders.tripId, tripId));
      const [watcher] = await context.db
        .insert(users)
        .values({ phoneHash: randomUUID() })
        .returning({ id: users.id });
      await context.db
        .insert(tripViews)
        .values({ tripId, userId: watcher!.id, viewedAt: new Date(START + 20 * 60 * SECOND) });
      const anil = recording.filter(({ rider }) => rider === 'anil');
      const truthAt = (seconds: number) =>
        anil.findLast(({ at }) => at <= seconds)!.along +
        (seconds % 20) * anil.findLast(({ at }) => at <= seconds)!.speed;

      let furthest = 0;
      let most = 0;
      let updates = 0;
      const sends = Map.groupBy(recording, ({ sentAt }) => sentAt);
      for (const [sentAt, samples] of sends) {
        const now = START + sentAt * SECOND;
        const entries = samples.map((sample, n) =>
          entry(point(tripId, riders[sample.rider], sample), now, n),
        );
        await processEntries(context, entries, now);
        const bus = await busOf(tripId);
        if (!bus) continue;
        updates += 1;
        const seconds = (Date.parse(bus.updated_at) - START) / SECOND;
        expect(Math.abs(bus.distance_along_m - truthAt(seconds))).toBeLessThan(120);
        expect(bus.distance_along_m).toBeGreaterThanOrEqual(furthest);
        furthest = bus.distance_along_m;
        most = Math.max(most, bus.sharers);
        // Through the dead zone of one phone, the other one keeps the bus moving.
        expect(now - Date.parse(bus.updated_at)).toBeLessThan(90 * SECOND);
      }
      expect(updates).toBeGreaterThan(200);
      expect(most).toBe(2);

      const trip = await tripOf(tripId);
      expect(trip).toMatchObject({ status: 'completed', endReason: 'last_stop' });
      expect(trip.startedAt?.getTime()).toBe(START);
      expect(await busOf(tripId)).toBeUndefined();
      expect(await onMap()).toEqual([]);
      expect(await context.redis.keys('*')).toEqual([]);

      // Phones heard of the trip once, then of its places, and of its end.
      const heard = toldOf();
      expect(heard[0]).toBe('live position');
      expect(heard.at(-1)).toBe('completed');
      expect(new Set(heard.slice(1, -1))).toEqual(new Set(['position']));
      const stopsLeft = told.flatMap(({ now }) => (now ? [Object.keys(now.etas).length] : []));
      expect(stopsLeft).toEqual([...stopsLeft].sort((a, b) => b - a));
      const open = sql`${tripRiders.leftAt} is null and ${tripRiders.tripId} = ${tripId}`;
      expect(await context.db.$count(tripRiders, open)).toBe(0);
      const rides = await context.db.select().from(tripRiders).where(eq(tripRiders.tripId, tripId));
      expect(rides.map(({ peopleHelped }) => peopleHelped)).toEqual([1, 1]);

      // Both agreed all the way, so both are trusted a little more; nobody was flagged.
      expect(await context.db.$count(riderFlags)).toBe(0);
      for (const userId of Object.values(riders)) expect(await trustOf(userId)).toBeCloseTo(0.55);

      // The jump and the detour are not saved. The points that came late are.
      const good = recording.filter(({ expect: expected }) => expected === 'ok');
      const kept = await context.db.$count(locationPoints);
      expect(kept).toBe(good.length);
    },
  );

  it(
    'rings a 5-minute alert 4 to 6 minutes before the bus reaches each stop, and scores every ETA',
    { timeout: 60_000 },
    async () => {
      const tripId = await newTrip();
      const riders = { anil: await newRider(tripId), meera: await newRider(tripId) };
      const stops = (await stopsOf(context.db, [routeId])).get(routeId)!;
      // A waiting rider with a phone at every stop.
      for (const { stopId } of stops) {
        const [waiting] = await context.db
          .insert(users)
          .values({ phoneHash: randomUUID() })
          .returning({ id: users.id });
        const userId = waiting!.id;
        await context.db
          .insert(devices)
          .values({ userId, pushToken: `ExponentPushToken[${stopId}]`, platform: 'android' });
        await context.db.insert(stopAlerts).values({ userId, tripId, stopId, minutesBefore: 5 });
      }
      /** When each stop's alert rang, by stop. */
      const rang = new Map<string, number>();
      let now = START;
      const alerts = {
        ...context,
        send: async (pushes: Push[]) => {
          for (const { data } of pushes) if (data.kind === 'trip') rang.set(data.stopId, now);
          return [];
        },
      };

      let firstEta: number | undefined;
      for (const [sentAt, samples] of Map.groupBy(recording, (sample) => sample.sentAt)) {
        now = START + sentAt * SECOND;
        told = [];
        const entries = samples.map((sample, n) =>
          entry(point(tripId, riders[sample.rider], sample), now, n),
        );
        await processEntries(context, entries, now);
        for (const { now: bus } of told) {
          if (!bus) continue;
          firstEta ??= now;
          const { etas, delayS, position } = bus;
          await checkBus(alerts, { tripId, routeId, etas, delayS, trusted: position.trusted }, now);
        }
      }

      const passes = await context.db
        .select()
        .from(stopPasses)
        .where(eq(stopPasses.tripId, tripId));
      // A stop the bus reached within 6 minutes of being seen rings at once, as it should.
      const fair = passes.filter(({ passedAt }) => passedAt.getTime() - firstEta! > 6 * MINUTE);
      // The bus starts at the first stop, and reaches the other five.
      expect(fair).toHaveLength(5);
      const early = fair.map(({ stopId, passedAt }) => {
        const at = rang.get(stopId);
        return at === undefined ? NaN : (passedAt.getTime() - at) / MINUTE;
      });
      for (const minutes of early) {
        expect(minutes).toBeGreaterThanOrEqual(4);
        expect(minutes).toBeLessThanOrEqual(6);
      }
      // Each stop rang once, before the bus came.
      expect(rang.size).toBe(passes.length);

      // Every stop the bus went by scored its ETAs, live and scheduled.
      const scored = await context.db.select().from(etaAccuracy);
      for (const { stopId } of passes) {
        const kinds = new Set(
          scored.filter((row) => row.stopId === stopId).map((row) => row.confidence),
        );
        expect(kinds).toContain('scheduled');
        expect(kinds.has('high') || kinds.has('low')).toBe(true);
      }
    },
  );

  it('shows one rider with low confidence, and puts the bus on the map', async () => {
    const tripId = await newTrip();
    const [a, b] = [await newRider(tripId), await newRider(tripId)];
    expect(await tripOf(tripId)).toMatchObject({ status: 'scheduled' });
    await send(await onRoad(tripId, a, 0, 1000));
    expect(await tripOf(tripId)).toMatchObject({ status: 'live', startedAt: new Date(START) });
    const alone = await busOf(tripId);
    expect(alone).toMatchObject({ route_id: routeId, direction: 'outbound', sharers: 1 });
    expect(alone?.trusted).toBe(1);
    expect(await onMap()).toEqual([tripId]);
    expect(told).toMatchObject([
      { tripId, routeId, status: 'live', now: { position: { distanceAlong: 1000, sharers: 1 } } },
    ]);

    await send(await onRoad(tripId, b, 5, 1050));
    const both = await busOf(tripId);
    expect(both?.sharers).toBe(2);
    expect(both?.trusted).toBe(2);
  });

  it('does not make a trip live for someone at home', async () => {
    const tripId = await newTrip();
    const userId = await newRider(tripId);
    await send(point(tripId, userId, { at: 0, lat: 31.9, lng: 76.9, accuracyM: 8, speed: 0 }));
    expect(await tripOf(tripId)).toMatchObject({ status: 'scheduled' });
    expect(await context.db.$count(locationPoints)).toBe(0);
  });

  it('saves points from before a long silence, but shows no bus for them', async () => {
    const tripId = await newTrip();
    const userId = await newRider(tripId);
    const old = await onRoad(tripId, userId, 0, 1000);
    const now = START + 11 * MINUTE;
    await processEntries(context, [entry(old, now)], now);
    expect(await tripOf(tripId)).toMatchObject({ status: 'scheduled' });
    expect(await context.db.$count(locationPoints)).toBe(1);
  });

  it('ends a trip after 10 minutes of silence, and takes it up again', async () => {
    const tripId = await newTrip();
    const userId = await newRider(tripId);
    await send(await onRoad(tripId, userId, 0, 1000));
    await endSilentTrips(context, START + 9 * MINUTE);
    expect(await tripOf(tripId)).toMatchObject({ status: 'live' });

    await endSilentTrips(context, START + 10 * MINUTE + SECOND);
    expect(await tripOf(tripId)).toMatchObject({
      status: 'completed',
      endReason: 'silence',
      endedAt: new Date(START),
    });
    expect(await busOf(tripId)).toBeUndefined();
    expect(await onMap()).toEqual([]);
    expect(toldOf()).toEqual(['live position', 'completed']);

    await send(await onRoad(tripId, userId, 15 * 60, 9000));
    expect(await tripOf(tripId)).toMatchObject({
      status: 'live',
      startedAt: new Date(START),
      endedAt: null,
      endReason: null,
    });
    expect(await onMap()).toEqual([tripId]);
  });

  it('keeps the time at each stop: predicted ahead, and real behind', async () => {
    const tripId = await newTrip();
    const userId = await newRider(tripId);
    const stops = (await stopsOf(context.db, [routeId])).get(routeId)!;
    const [first, second, ...rest] = stops.sort((a, b) => a.along - b.along);
    const timesIn = async (key: (id: string) => string) => context.redis.hgetall(key(tripId));
    const ids = (list: typeof stops) => list.map(({ stopId }) => stopId).sort();

    await send(await onRoad(tripId, userId, 0, second!.along - 200));
    expect(Object.keys(await timesIn(etaKey)).sort()).toEqual(ids([second!, ...rest]));
    // Nobody was sharing when it went by the first stop.
    expect(await timesIn(passedKey)).not.toHaveProperty(first!.stopId);

    await send(await onRoad(tripId, userId, 40, second!.along + 200));
    expect(Object.keys(await timesIn(etaKey)).sort()).toEqual(ids(rest));
    const passed = await timesIn(passedKey);
    expect(Object.keys(passed)).toEqual([second!.stopId]);
    expect((Date.parse(passed[second!.stopId]!) - START) / SECOND).toBeCloseTo(20, 0);
  });

  it('keeps an ETA a minute, and scores them all when the bus goes by', async () => {
    const tripId = await newTrip();
    const userId = await newRider(tripId);
    const stops = (await stopsOf(context.db, [routeId])).get(routeId)!;
    const [, second] = stops.sort((a, b) => a.along - b.along);
    const kept = () => context.db.select().from(etaPredictions);

    await send(await onRoad(tripId, userId, 0, second!.along - 1200));
    await send(await onRoad(tripId, userId, 30, second!.along - 900));
    await send(await onRoad(tripId, userId, 70, second!.along - 300));
    const forSecond = (await kept()).filter(({ stopId }) => stopId === second!.stopId);
    expect(forSecond.map(({ madeAt }) => (madeAt.getTime() - START) / SECOND)).toEqual([0, 70]);
    expect(forSecond.every(({ confidence }) => confidence === 'low')).toBe(true);

    await send(await onRoad(tripId, userId, 100, second!.along + 300));
    const scored = await context.db
      .select()
      .from(etaAccuracy)
      .where(eq(etaAccuracy.stopId, second!.stopId));
    expect(scored.map(({ confidence }) => confidence).sort()).toEqual(['low', 'low', 'scheduled']);
    const live = scored.filter(({ confidence }) => confidence === 'low');
    expect(live.map(({ horizonS }) => horizonS).sort((a, b) => a - b)).toEqual([15, 85]);
    expect(scored.every(({ routeId: route }) => route === routeId)).toBe(true);
    // Scored once: what is kept is for the stops still ahead.
    expect((await kept()).some(({ stopId }) => stopId === second!.stopId)).toBe(false);
    expect(await context.db.select().from(stopPasses)).toMatchObject([
      { tripId, stopId: second!.stopId },
    ]);
  });

  it('says how late a live bus is, and calls it late from 5 minutes', async () => {
    const tripId = await newTrip('outbound', '08:30:00');
    const userId = await newRider(tripId);
    // 09:30 in India, still near the start of a bus that should have left at 08:30.
    await send(await onRoad(tripId, userId, 0, 1000));
    const bus = await busOf(tripId);
    expect(bus?.status).toBe('delayed');
    expect(bus?.delay_s).toBeGreaterThan(50 * 60);
    expect(told.at(-1)?.now?.delayS).toBe(bus?.delay_s);
  });

  it('learns at night how long each stretch takes and how late each departure is', async () => {
    const stops = (await stopsOf(context.db, [routeId])).get(routeId)!;
    const [first, second] = stops.sort((a, b) => a.along - b.along);
    const [departure] = await context.db
      .select()
      .from(schema.scheduledTrips)
      .where(eq(schema.scheduledTrips.direction, 'outbound'))
      .limit(1);
    // Three Saturdays at 10:00 in India: 5 minutes from one stop to the next, 2 minutes late.
    for (const week of [0, 1, 2]) {
      const passedAt = START + 30 * MINUTE + week * 7 * DAY_MS;
      const [run] = await context.db
        .insert(trips)
        .values({ scheduledTripId: departure!.id, serviceDate: dateOf(passedAt) })
        .returning({ id: trips.id });
      await context.db.insert(stopPasses).values(
        [first!, second!].map(({ stopId }, n) => ({
          tripId: run!.id,
          stopId,
          scheduledTripId: departure!.id,
          routeId,
          passedAt: new Date(passedAt + n * 5 * MINUTE),
          timetableAt: new Date(passedAt + n * 5 * MINUTE - 2 * MINUTE),
        })),
      );
    }
    const now = START + 15 * DAY_MS;

    expect(await learnIfDue(context, now)).toBe(true);
    expect(await learnIfDue(context, now + MINUTE)).toBe(false);
    expect(await context.db.select().from(schema.segmentTimes)).toMatchObject([
      { fromStop: first!.stopId, toStop: second!.stopId, hourOfWeek: 5 * 24 + 10, p50S: 300 },
    ]);
    const [usual] = await context.db
      .select()
      .from(schema.scheduledTrips)
      .where(eq(schema.scheduledTrips.id, departure!.id));
    expect(usual).toMatchObject({ typicalDelayS: 120, delaySamples: 3 });

    const history = (await createHistory(context.db).load([routeId], now))(routeId);
    expect(history(first!.stopId, second!.stopId, START + 30 * MINUTE)).toBe(300);
    // Another hour has seen no bus: then every hour together.
    expect(history(first!.stopId, second!.stopId, START + 3 * DAY_MS)).toBe(300);
    expect(history(second!.stopId, first!.stopId, START)).toBeUndefined();
  });

  it('tells phones of a new bus, though its first batch failed halfway', async () => {
    const tripId = await newTrip();
    const userId = await newRider(tripId);
    const first = await onRoad(tripId, userId, 0, 1000);
    // PostgreSQL has saved it, then Redis is gone.
    const broken = vi.spyOn(context.redis, 'multi').mockImplementationOnce(() => {
      throw new Error('Connection is closed');
    });
    await expect(send(first)).rejects.toThrow('Connection is closed');
    broken.mockRestore();
    expect(await tripOf(tripId)).toMatchObject({ status: 'live' });
    expect(told).toEqual([]);

    await send(first);
    expect(toldOf()).toEqual(['live position']);
  });

  it('rejects points from a mock-location app, and lowers that rider’s trust once', async () => {
    const tripId = await newTrip();
    const [honest, faker] = [await newRider(tripId), await newRider(tripId)];
    await send(await onRoad(tripId, honest, 0, 1000), {
      ...(await onRoad(tripId, faker, 0, 1010)),
      mocked: true,
    });
    expect(await busOf(tripId)).toMatchObject({ sharers: 1, trusted: 1 });
    // Its next points count for nothing either, though they no longer say so.
    await send(await onRoad(tripId, honest, 20, 1200), await onRoad(tripId, faker, 20, 1210));
    expect(await busOf(tripId)).toMatchObject({ sharers: 1, trusted: 1 });
    await send({ ...(await onRoad(tripId, faker, 40, 1410)), mocked: true });
    expect(await context.db.$count(locationPoints, eq(locationPoints.userId, faker))).toBe(0);

    expect(await context.db.select().from(riderFlags)).toMatchObject([
      { tripId, userId: faker, reason: 'mock_location', saidOnBus: null },
    ]);
    expect(await trustOf(faker)).toBeCloseTo(0.2);
    expect(await trustOf(honest)).toBeCloseTo(0.5);
    const [ride] = await context.db.select().from(tripRiders).where(eq(tripRiders.userId, faker));
    expect(ride?.trustScore).toBe(0);
  });

  it('shows no bus that only a mock-location app shares', async () => {
    const tripId = await newTrip();
    const faker = await newRider(tripId);
    await send({ ...(await onRoad(tripId, faker, 0, 1000)), mocked: true });
    await send(await onRoad(tripId, faker, 20, 1200), await onRoad(tripId, faker, 40, 1400));
    expect(await tripOf(tripId)).toMatchObject({ status: 'scheduled' });
    expect(await busOf(tripId)).toBeUndefined();
    expect(await onMap()).toEqual([]);
  });

  it('asks a rider who stays more than 300 m from the bus for over a minute', async () => {
    const tripId = await newTrip();
    const [a, b, away] = [await newRider(tripId), await newRider(tripId), await newRider(tripId)];
    const asked: string[] = [];
    const listener = context.redis.duplicate();
    listener.on('message', (_channel: string, message: string) => void asked.push(message));
    await listener.subscribe(OFF_BUS_CHANNEL);

    for (let at = 0; at <= 120; at += 20) {
      await send(
        await onRoad(tripId, a, at, 1000 + at * 10),
        await onRoad(tripId, b, at, 1020 + at * 10),
        await onRoad(tripId, away, at, 2000 + at * 10),
      );
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
    listener.disconnect();

    expect(await busOf(tripId)).toMatchObject({ sharers: 2 });
    expect(await context.db.select().from(riderFlags)).toMatchObject([
      { tripId, userId: away, reason: 'off_bus', saidOnBus: null },
    ]);
    expect(asked.map((message) => JSON.parse(message))).toEqual([{ tripId, userId: away }]);
    expect(await trustOf(away)).toBeCloseTo(0.4);
    expect(await trustOf(a)).toBeCloseTo(0.5);

    // The alerts worker asks on each of the rider's phones, in its language.
    await context.db.insert(devices).values([
      { userId: away, pushToken: 'ExponentPushToken[en]', platform: 'android', lang: 'en' },
      { userId: away, pushToken: 'ExponentPushToken[hi]', platform: 'android', lang: 'hi' },
    ]);
    const sent: Push[] = [];
    const sender = async (pushes: Push[]) => {
      sent.push(...pushes);
      return [];
    };
    await askOnBus({ ...context, send: sender }, { tripId, userId: away });
    expect(sent).toMatchObject([
      { to: 'ExponentPushToken[en]', title: 'Are you on this bus?', channelId: 'sharing' },
      { to: 'ExponentPushToken[hi]', title: 'क्या आप इसी बस में हैं?', channelId: 'sharing' },
    ]);
    expect(sent.map(({ data }) => data)).toEqual([
      { kind: 'onBus', tripId },
      { kind: 'onBus', tripId },
    ]);
    await context.db.delete(devices);
  });

  it('does not end a trip because someone waits at the last stop', async () => {
    const tripId = await newTrip();
    const userId = await newRider(tripId);
    for (const at of [0, 20, 40]) await send(await onRoad(tripId, userId, at, 40_400));
    expect(await tripOf(tripId)).toMatchObject({ status: 'live' });
  });

  it('never brings back a trip that arrived or was cancelled', async () => {
    const tripId = await newTrip();
    const userId = await newRider(tripId);
    for (const values of [
      { status: 'completed', endReason: 'last_stop' },
      { status: 'cancelled', endReason: null },
    ] as const) {
      await context.db.update(trips).set(values).where(eq(trips.id, tripId));
      await send(await onRoad(tripId, userId, 0, 1000));
      expect(await tripOf(tripId)).toMatchObject(values);
      expect(await onMap()).toEqual([]);
    }
  });

  it('keeps nothing of an account that was deleted while its points waited', async () => {
    const tripId = await newTrip();
    const userId = await newRider(tripId);
    const waiting = await onRoad(tripId, userId, 0, 1000);
    await context.db.delete(users).where(eq(users.id, userId));
    await send(waiting);
    expect(await context.db.$count(locationPoints)).toBe(0);
    expect(await tripOf(tripId)).toMatchObject({ status: 'scheduled' });
  });

  it('gives the same result when a batch is handled twice', async () => {
    const tripId = await newTrip();
    const userId = await newRider(tripId);
    const batch = [await onRoad(tripId, userId, 0, 1000), await onRoad(tripId, userId, 20, 1200)];
    await send(...batch);
    expect(await tripOf(tripId)).toMatchObject({ startedAt: new Date(START) });
    const once = await busOf(tripId);
    await send(...batch);
    expect(await busOf(tripId)).toEqual(once);
    expect(await context.db.$count(locationPoints)).toBe(2);
  });

  it('reads the stream, also what an earlier run did not finish', async () => {
    const tripId = await newTrip();
    const userId = await newRider(tripId);
    const add = async (secondsAgo: number, along: number) => {
      const at = (Date.now() - START) / SECOND - secondsAgo;
      const json = JSON.stringify(await onRoad(tripId, userId, at, along));
      await context.redis.xadd(POINTS_STREAM, '*', 'point', json);
    };
    // As if the worker had crashed right after reading its first point.
    await add(40, 1000);
    await context.redis.xadd(POINTS_STREAM, '*', 'point', 'not a point');
    await context.redis.xgroup('CREATE', POINTS_STREAM, 'location', '0');
    await context.redis.xreadgroup(
      'GROUP',
      'location',
      'worker',
      'COUNT',
      2,
      'STREAMS',
      POINTS_STREAM,
      '>',
    );

    const stop = await locationWorker.start(context);
    try {
      await vi.waitFor(async () => expect((await busOf(tripId))?.distance_along_m).toBe(1000));
      await add(20, 1200);
      await vi.waitFor(async () => expect((await busOf(tripId))?.distance_along_m).toBe(1200));
      // Nothing is left behind, not even what could not be read.
      expect(await context.redis.xlen(POINTS_STREAM)).toBe(0);
    } finally {
      await stop();
    }
  });

  it('deletes points after 30 days, and makes room for the days ahead', async () => {
    const tripId = await newTrip();
    const userId = await newRider(tripId);
    const now = Date.parse('2026-03-01T06:00:00Z');
    const daysAgo = (days: number) => new Date(now - days * 24 * 60 * MINUTE);
    await context.db.execute(sql`select create_location_partitions('2026-01-28'::date, 3)`);
    const ages = [45, 31, 30.1, 28, 0];
    await context.db.insert(locationPoints).values(
      ages.map((days) => ({
        tripId,
        userId,
        recordedAt: daysAgo(days),
        location: { lat: 31.6, lng: 76.5 },
        accuracyM: 8,
      })),
    );
    expect(await cleanPoints(context.db, now)).toEqual([
      'location_points_20260128',
      'location_points_20260129',
      'location_points_20260130',
    ]);
    expect(await context.db.$count(locationPoints)).toBe(2);
    const [tomorrow] = await context.db.execute(
      sql`select to_regclass('location_points_20260302') is not null as found`,
    );
    expect(tomorrow).toEqual({ found: true });
    expect(await cleanPoints(context.db, now)).toEqual([]);
  });
});
