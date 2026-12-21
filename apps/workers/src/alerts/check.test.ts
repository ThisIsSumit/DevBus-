import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { createDb, migrateDb, schema } from '@devbus/db';
import {
  alertFiredKey,
  dayOf,
  ETA_CHANNEL,
  runOf,
  timetableAt,
  type BusEtaUpdate,
} from '@devbus/shared';
import { and, asc, eq, sql } from 'drizzle-orm';
import { Redis } from 'ioredis';
import { pino } from 'pino';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { roadFile, timetableFile } from '../../../api/seed/files';
import { seedRoute, stableId } from '../../../api/seed/seedRoute';

import { checkBus, checkTimetable, type AlertsContext } from './check';
import { createAlertsWorker } from './index';
import type { Push } from './push';

const { devices, routeStops, scheduledTrips, stopAlerts, stops, trips, users } = schema;

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL ?? '';
const TEST_REDIS_URL = process.env.TEST_REDIS_URL ?? '';

const readJson = (file: string) =>
  JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8')) as unknown;
const road = roadFile.parse(readJson('../../../api/seed/hamirpur-una.geojson'));
const timetable = timetableFile.parse(readJson('../../../api/seed/hamirpur-una.timetable.json'));
const routeId = stableId('route HMR-UNA');

const MINUTE = 60_000;
/** A Saturday, 08:30 in India. */
const SERVICE_DATE = '2026-01-17';
const NOW = Date.parse('2026-01-17T03:00:00Z');
const SATURDAY = 6;

/** Databases of their own, as the other tests run at the same time. */
async function ownDatabases() {
  const url = new URL(TEST_DATABASE_URL);
  const name = `${url.pathname.slice(1)}_alerts`;
  const admin = createDb(TEST_DATABASE_URL);
  const found = await admin.db.execute(sql`select 1 from pg_database where datname = ${name}`);
  if (found.length === 0) await admin.db.execute(sql`create database ${sql.identifier(name)}`);
  await admin.close();
  url.pathname = `/${name}`;
  const redisUrl = new URL(TEST_REDIS_URL);
  redisUrl.pathname = '/3';
  return { databaseUrl: url.href, redisUrl: redisUrl.href };
}

describe.skipIf(!TEST_DATABASE_URL || !TEST_REDIS_URL)('with PostgreSQL and Redis', () => {
  let context: AlertsContext;
  let close: () => Promise<void>;
  let sent: Push[] = [];
  /** Tokens Expo says are gone. */
  let gone: string[] = [];
  /** The outbound 08:30, and a stop half way. */
  let departure: { id: string; departTime: string };
  let stop: { id: string; nameEn: string; nameHi: string; distanceAlongM: number };

  beforeAll(async () => {
    const { databaseUrl, redisUrl } = await ownDatabases();
    const migrations = new URL('../../../../packages/db/migrations', import.meta.url);
    await migrateDb(databaseUrl, fileURLToPath(migrations));
    const database = createDb(databaseUrl);
    close = database.close;
    context = {
      db: database.db,
      redis: new Redis(redisUrl),
      log: pino({ level: 'silent' }),
      send: async (pushes) => {
        sent.push(...pushes);
        return pushes.flatMap(({ to }) => (gone.includes(to) ? [to] : []));
      },
    };
    await context.db.delete(trips);
    await seedRoute(context.db, road, timetable);
    const [outbound] = await context.db
      .select({ id: scheduledTrips.id, departTime: scheduledTrips.departTime })
      .from(scheduledTrips)
      .where(
        and(eq(scheduledTrips.direction, 'outbound'), eq(scheduledTrips.departTime, '08:30:00')),
      );
    departure = outbound!;
    const onRoute = await context.db
      .select({
        id: stops.id,
        nameEn: stops.nameEn,
        nameHi: stops.nameHi,
        distanceAlongM: routeStops.distanceAlongM,
      })
      .from(routeStops)
      .innerJoin(stops, eq(stops.id, routeStops.stopId))
      .where(eq(routeStops.routeId, routeId))
      .orderBy(asc(routeStops.seq));
    stop = onRoute[Math.floor(onRoute.length / 2)]!;
  });
  beforeEach(async () => {
    sent = [];
    gone = [];
    await context.redis.flushdb();
    await context.db.delete(trips);
    await context.db.delete(stopAlerts);
    await context.db.delete(users);
  });
  afterAll(async () => {
    context?.redis.disconnect();
    await close?.();
  });

  async function liveTrip(serviceDate = SERVICE_DATE) {
    const [trip] = await context.db
      .insert(trips)
      .values({ scheduledTripId: departure.id, serviceDate, status: 'live' })
      .returning({ id: trips.id });
    return trip!.id;
  }
  async function rider(lang = 'en', token = `ExponentPushToken[${randomUUID()}]`) {
    const [user] = await context.db
      .insert(users)
      .values({ phoneHash: randomUUID() })
      .returning({ id: users.id });
    await context.db
      .insert(devices)
      .values({ userId: user!.id, pushToken: token, platform: 'android', lang });
    return { userId: user!.id, token };
  }
  async function alert(values: Partial<typeof stopAlerts.$inferInsert> & { userId: string }) {
    const [row] = await context.db
      .insert(stopAlerts)
      .values({ stopId: stop.id, minutesBefore: 5, ...values })
      .returning({ id: stopAlerts.id });
    return row!.id;
  }
  const busAt = (tripId: string, minutes: number, delayS: number | null = 60): BusEtaUpdate => ({
    tripId,
    routeId,
    etas: { [stop.id]: new Date(NOW + minutes * MINUTE).toISOString() },
    delayS,
    trusted: 2,
  });

  it('tells once when the bus is close enough, in the language of the phone', async () => {
    const tripId = await liveTrip();
    const { userId, token } = await rider();
    const hindi = await rider('hi');
    const alertId = await alert({ userId, tripId });
    await alert({ userId: hindi.userId, tripId, minutesBefore: 3 });

    await checkBus(context, busAt(tripId, 6), NOW);
    expect(sent).toEqual([]);

    await checkBus(context, busAt(tripId, 4.5), NOW);
    expect(sent).toEqual([
      {
        to: token,
        channelId: 'arrivals',
        title: 'Your bus is 5 min away',
        body: `Hamirpur ↔ Una. ${stop.nameEn} at about 08:34 · live, high confidence.`,
        data: {
          kind: 'trip',
          alertId,
          repeating: false,
          tripId,
          routeId,
          stopId: stop.id,
          minutesBefore: 5,
          tellIfLate: true,
          time: '2026-01-17T03:04:30.000Z',
        },
      },
    ]);
    const [saved] = await context.db.select().from(stopAlerts).where(eq(stopAlerts.id, alertId));
    expect(saved?.firedAt?.getTime()).toBe(NOW);

    sent = [];
    await checkBus(context, busAt(tripId, 2), NOW);
    expect(sent.map(({ to, title }) => [to, title])).toEqual([
      [hindi.token, 'आपकी बस 2 मिनट दूर है'],
    ]);
  });

  it('tells once when the bus runs 10 or more minutes late, if asked', async () => {
    const tripId = await liveTrip();
    const asked = await rider();
    const quiet = await rider();
    await alert({ userId: asked.userId, tripId });
    await alert({ userId: quiet.userId, tripId, tellIfLate: false });

    await checkBus(context, busAt(tripId, 30, 9 * 60), NOW);
    expect(sent).toEqual([]);
    await checkBus(context, busAt(tripId, 30, 12 * 60), NOW);
    await checkBus(context, busAt(tripId, 29, 13 * 60), NOW);
    expect(sent).toMatchObject([
      {
        to: asked.token,
        channelId: 'late',
        title: 'Your bus is running late',
        body: `Hamirpur ↔ Una. Now at ${stop.nameEn} at about 09:00, 12 min later than expected.`,
        data: { kind: 'late', tripId, stopId: stop.id },
      },
    ]);
  });

  it('says nothing about a bus that has gone by the stop', async () => {
    const tripId = await liveTrip();
    const { userId } = await rider();
    await alert({ userId, tripId });
    await checkBus(context, { ...busAt(tripId, 1, 20 * 60), etas: {} }, NOW);
    expect(sent).toEqual([]);
  });

  it('tells repeating alerts on their days only, once for each run', async () => {
    const tripId = await liveTrip();
    const saturday = await rider();
    const weekdays = await rider();
    const alertId = await alert({
      userId: saturday.userId,
      scheduledTripId: departure.id,
      daysOfWeek: [SATURDAY],
      label: 'To work',
    });
    await alert({
      userId: weekdays.userId,
      scheduledTripId: departure.id,
      daysOfWeek: [1, 2, 3, 4, 5],
    });
    const off = await rider();
    await alert({
      userId: off.userId,
      scheduledTripId: departure.id,
      daysOfWeek: [SATURDAY],
      enabled: false,
    });

    await checkBus(context, busAt(tripId, 3), NOW);
    await checkBus(context, busAt(tripId, 2), NOW);
    expect(sent).toMatchObject([
      { to: saturday.token, data: { kind: 'trip', alertId, repeating: true, tripId } },
    ]);
    // A repeating alert remembers its runs in Redis only.
    const [saved] = await context.db.select().from(stopAlerts).where(eq(stopAlerts.id, alertId));
    expect(saved?.firedAt).toBeNull();
    expect(
      await context.redis.exists(alertFiredKey(alertId, runOf(departure.id, SERVICE_DATE))),
    ).toBe(1);
  });

  it('waits while snoozed, and forgets phones that dropped the app', async () => {
    const tripId = await liveTrip();
    const { userId, token } = await rider();
    await alert({ userId, tripId, snoozedUntil: new Date(NOW + 2 * MINUTE) });

    await checkBus(context, busAt(tripId, 4), NOW);
    expect(sent).toEqual([]);
    gone = [token];
    await checkBus(context, busAt(tripId, 2), NOW + 2 * MINUTE);
    expect(sent).toHaveLength(1);
    expect(await context.db.$count(devices, eq(devices.userId, userId))).toBe(0);
  });

  it('tells repeating alerts by the timetable while nobody shares the bus', async () => {
    const { userId, token } = await rider();
    const alertId = await alert({
      userId,
      scheduledTripId: departure.id,
      daysOfWeek: [SATURDAY],
      minutesBefore: 10,
    });
    const arrives = timetableAt(dayOf(SERVICE_DATE), departure.departTime, stop.distanceAlongM);
    const buzzAt = arrives - 10 * MINUTE;

    await checkTimetable(context, buzzAt - MINUTE);
    expect(sent).toEqual([]);
    await checkTimetable(context, buzzAt + 30_000);
    await checkTimetable(context, buzzAt + 90_000);
    expect(sent).toMatchObject([
      {
        to: token,
        channelId: 'arrivals',
        title: 'Hamirpur ↔ Una: in 10 min',
        data: { kind: 'weekly', alertId, stopId: stop.id },
      },
    ]);
    expect(sent[0]?.body).toMatch(/^Scheduled at \d\d:\d\d · /);

    // Live: the bus's own ETAs tell.
    sent = [];
    await context.redis.flushdb();
    await liveTrip();
    await checkTimetable(context, buzzAt + 30_000);
    expect(sent).toEqual([]);
  });

  it('hears the ETAs the location worker publishes', async () => {
    const tripId = await liveTrip();
    const { userId, token } = await rider();
    await alert({ userId, tripId, minutesBefore: 60 });
    const pushes: Push[] = [];
    const worker = createAlertsWorker({ send: async (more) => (pushes.push(...more), []) });
    const stopWorker = await worker.start(context);
    try {
      // The worker goes by the real clock.
      const close = {
        ...busAt(tripId, 0),
        etas: { [stop.id]: new Date(Date.now() + 10 * MINUTE).toISOString() },
      };
      await context.redis.publish(ETA_CHANNEL, JSON.stringify(close));
      await vi.waitFor(() => expect(pushes.map(({ to }) => to)).toEqual([token]));
    } finally {
      await stopWorker();
    }
  });
});
