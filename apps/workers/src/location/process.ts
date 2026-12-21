import { schema } from '@devbus/db';
import {
  busKey,
  confidenceOf,
  etaKey,
  liveKey,
  OFF_BUS_CHANNEL,
  passedKey,
  POINTS_STREAM,
  ridersKey,
  streamPoint,
  toPosition,
  type BusState,
  type OffBusFlag,
} from '@devbus/shared';
import type { ChainableCommander, Redis } from 'ioredis';

import type { HistoryLoader } from '../eta/history';
import { forecast, type Pass } from '../eta/live';
import { remember, type Place } from '../eta/predict';
import { record, SAMPLE_EVERY_MS, type Sample } from '../eta/record';
import type { Context as WorkerContext } from '../worker';

import { matchPoints, placeOnRoad, stopsOf, type Matched, type Received, type Trip } from './match';
import { merge, type Bus } from './merge';
import type { Publisher } from './publisher';
import { follow, type Rider, type Sign, type Verdict } from './riders';
import { arrive, endSilent, findSilent, goLive, SILENT_MS } from './trips';
import { flagRiders, rewardRiders, type Flag } from './trust';
import { agreed, watchRiders, type Watch } from './watch';

export const GROUP = 'location';

export type Context = WorkerContext & { publisher: Publisher; history: HistoryLoader };

/** What Redis returns: the id, which starts with the time it was added, and names with values. */
export type Entry = [id: string, fields: string[] | null];

/** Longer than any silence, in case a trip is never ended. */
const KEPT_S = 60 * 60;

type TripState = {
  riders: Record<string, Rider>;
  /** By user id. Missing in a state from before it was kept. */
  watch?: Record<string, Watch>;
  bus?: Pick<Bus, 'at' | 'along'>;
  /** Has been far enough from the last stop for the trip to end there. */
  armed?: boolean;
  /** The places of the bus in the last 5 minutes, for its speed. */
  track?: Place[];
  /** When its ETAs were last kept for scoring. */
  sampledAt?: number;
  late?: boolean;
};

/** What a new place of the bus tells. */
type Outlook = {
  /** Stop id and predicted time, in the order the bus gets there. */
  times: [stopId: string, time: number][];
  delayS: number | null;
  late: boolean;
  /** It was not late before, or was. */
  turned: boolean;
  passes: Pass[];
  sample?: Sample;
};

/** The app stops sharing this close to a stop, so no later point comes. */
const ARRIVED_M = 150;
const ARMED_BEYOND_M = 300;

/**
 * Turns a batch of points into bus positions. First PostgreSQL, then Redis together with the
 * acknowledgement, so a batch that fails halfway can simply be done again. Phones hear of it last.
 */
export async function processEntries(
  { db, redis, log, publisher, history }: Context,
  entries: Entry[],
  now: number,
) {
  const matched = await matchPoints(db, readPoints(entries, log));
  const trips = Map.groupBy(matched, ({ trip }) => trip.id);
  const ids = [...trips.keys()];
  const saved = ids.length > 0 ? await redis.mget(ids.map(ridersKey)) : [];

  const keep: Matched[] = [];
  const counts: Partial<Record<Verdict | 'mocked', number>> = {};
  const updates = [...trips.values()].map((points, index) => {
    const { trip } = points[0]!;
    const state: TripState = JSON.parse(saved[index] ?? '{"riders":{}}');
    let firstAt = Infinity;
    const flags: Flag[] = [];
    for (const { point, verdict, mocked } of takeIn(state, trip, points)) {
      if (mocked)
        flags.push({ tripId: trip.id, userId: point.point.userId, reason: 'mock_location' });
      counts[verdict] = (counts[verdict] ?? 0) + 1;
      if (verdict === 'ok' || verdict === 'late') keep.push(point);
      if (verdict === 'ok') firstAt = Math.min(firstAt, point.at);
    }
    const bus = trip.over ? undefined : merge(Object.values(state.riders), contextOf(trip, state));
    // The last points of a long stretch without signal say nothing about now.
    const live = bus && now - bus.at < SILENT_MS ? bus : undefined;
    const before = state.bus;
    if (live) {
      state.bus = { at: live.at, along: live.along };
      const away = watchRiders((state.watch ??= {}), state.riders, live, contextOf(trip, state));
      for (const userId of away) flags.push({ tripId: trip.id, userId, reason: 'off_bus' });
    }
    const left = live ? (trip.lastStopM - live.along) * signOf(trip) : Infinity;
    const arrived = state.armed === true && left <= ARRIVED_M;
    firstAt = Math.min(firstAt, live?.at ?? firstAt);
    return { trip, state, before, live, arrived, firstAt, flags };
  });

  const moving = updates.flatMap(({ trip, before, live, arrived }) =>
    live && !arrived ? [{ trip, before, bus: live }] : [],
  );
  const places = await placeOnRoad(
    db,
    moving.map(({ trip, bus }) => ({ ...trip, along: bus.along })),
  );
  const stops = await stopsOf(db, [...new Set(updates.map(({ trip }) => trip.routeId))]);
  const onMap = await findOnMap(
    redis,
    updates.map(({ trip }) => trip),
  );

  const learned = await history.load(
    [...new Set(updates.flatMap(({ trip, live }) => (live ? [trip.routeId] : [])))],
    now,
  );
  const outlooks = new Map<string, Outlook>();
  for (const { trip, state, before, live, arrived } of updates) {
    if (!live) continue;
    state.track = remember(state.track, { at: live.at, along: live.along });
    const wasLate = state.late ?? false;
    const { times, delayS, late, passes } = forecast({
      trip,
      stops: stops.get(trip.routeId) ?? [],
      bus: live,
      before,
      track: state.track,
      history: learned(trip.routeId),
      wasLate,
      arrived,
    });
    state.late = late;
    const due = times.length > 0 && !(live.at - (state.sampledAt ?? -Infinity) < SAMPLE_EVERY_MS);
    if (due) state.sampledAt = live.at;
    outlooks.set(trip.id, {
      times,
      delayS,
      late,
      turned: late !== wasLate,
      passes,
      sample: due ? { madeAt: live.at, confidence: confidenceOf(live), times } : undefined,
    });
  }

  const flagged = await db.transaction(async (tx) => {
    if (keep.length > 0) {
      await tx.insert(schema.locationPoints).values(keep.map(toRow)).onConflictDoNothing();
    }
    for (const { trip, state, live, arrived, firstAt } of updates) {
      if (live && trip.status !== 'live') await goLive(tx, trip.id, firstAt);
      if (live && arrived && (await arrive(tx, trip.id, live.at))) {
        const watch = Object.entries(state.watch ?? {});
        await rewardRiders(
          tx,
          watch.flatMap(([userId, seen]) => (agreed(seen) ? [userId] : [])),
        );
      }
    }
    await record(
      tx,
      updates.flatMap(({ trip }) => {
        const outlook = outlooks.get(trip.id);
        return outlook ? [{ trip, passes: outlook.passes, sample: outlook.sample }] : [];
      }),
    );
    return flagRiders(
      tx,
      updates.flatMap(({ flags }) => flags),
    );
  });

  const change = redis.multi();
  for (const { trip, state, arrived } of updates) {
    if (trip.over || arrived) forget(change, trip.id, trip.routeId);
    else change.set(ridersKey(trip.id), JSON.stringify(state), 'EX', KEPT_S);
  }
  const news = moving.map(({ trip, bus }, index) => {
    const { lat, lng, heading } = places[index]!;
    const { times, delayS, late, turned, passes } = outlooks.get(trip.id)!;
    const state: BusState = {
      route_id: trip.routeId,
      direction: trip.direction,
      lat,
      lng,
      distance_along_m: Math.round(bus.along),
      speed: Number(bus.speed.toFixed(2)),
      heading: heading === null ? null : Math.round(heading),
      sharers: bus.sharers,
      trusted: bus.trusted,
      confidence: Number(bus.confidence.toFixed(3)),
      updated_at: new Date(bus.at).toISOString(),
      status: late ? 'delayed' : 'live',
      delay_s: delayS,
    };
    const iso = (time: number) => new Date(time).toISOString();
    const etas = Object.fromEntries(times.map(([stopId, time]) => [stopId, iso(time)]));
    const passed = Object.fromEntries(
      passes.map(({ stopId, passedAt }) => [stopId, iso(passedAt)]),
    );

    change.hset(busKey(trip.id), {
      ...state,
      heading: state.heading ?? '',
      delay_s: state.delay_s ?? '',
    });
    change.del(etaKey(trip.id));
    if (Object.keys(etas).length > 0) change.hset(etaKey(trip.id), etas);
    if (Object.keys(passed).length > 0) change.hset(passedKey(trip.id), passed);
    for (const key of [busKey, etaKey, passedKey]) change.expire(key(trip.id), KEPT_S);
    change.geoadd(liveKey(trip.routeId), lng, lat, trip.id);
    return { trip, turned, late, now: { position: toPosition(trip.id, state), etas, delayS } };
  });
  if (entries.length > 0) {
    const done = entries.map(([id]) => id);
    // Deleted too: where a rider was is not kept longer than it is needed.
    change.xack(POINTS_STREAM, GROUP, ...done).xdel(POINTS_STREAM, ...done);
  }
  for (const [error] of (await change.exec()) ?? []) if (error) throw error;

  const about = (trip: Trip) => ({
    tripId: trip.id,
    routeId: trip.routeId,
    stopIds: (stops.get(trip.routeId) ?? []).map(({ stopId }) => stopId),
  });
  for (const { trip, turned, late, now: latest } of news) {
    // A bus that is new on the map is announced as live; the list it is then fetched with says late.
    const status = !onMap.has(trip.id) ? 'live' : turned ? (late ? 'delayed' : 'live') : undefined;
    publisher.update({ ...about(trip), status, now: latest });
  }
  for (const { trip, arrived } of updates) {
    if ((trip.over || arrived) && onMap.has(trip.id)) {
      const status = trip.status === 'cancelled' ? 'cancelled' : 'completed';
      publisher.update({ ...about(trip), status });
    }
  }
  // The alerts worker asks them "Are you on this bus?".
  for (const { tripId, userId, reason } of flagged) {
    if (reason !== 'off_bus') continue;
    const flag: OffBusFlag = { tripId, userId };
    await redis.publish(OFF_BUS_CHANNEL, JSON.stringify(flag)).catch((error: unknown) => {
      log.warn(error, 'Could not ask a rider whether they are on the bus');
    });
  }
  if (flagged.length > 0) log.info({ flags: flagged.length }, 'flagged riders');
  log.debug({ ...counts, unknown: entries.length - matched.length }, 'points');
}

/** Completes the trips that nobody has sent a point of for 10 minutes. */
export async function endSilentTrips({ db, redis, log, publisher }: Context, now: number) {
  const silent = await findSilent(db, now);
  if (silent.length === 0) return;
  // First off the map: if this stops halfway, the next check finds the same trips again.
  const change = redis.multi();
  for (const { id, routeId } of silent) forget(change, id, routeId);
  for (const [error] of (await change.exec()) ?? []) if (error) throw error;
  const ids = silent.map(({ id }) => id);
  await endSilent(db, ids);
  const stops = await stopsOf(db, [...new Set(silent.map(({ routeId }) => routeId))]);
  for (const { id, routeId } of silent) {
    const stopIds = (stops.get(routeId) ?? []).map(({ stopId }) => stopId);
    publisher.update({ tripId: id, routeId, stopIds, status: 'completed' });
  }
  log.info({ trips: ids }, 'ended after silence');
}

function forget(change: ChainableCommander, tripId: string, routeId: string) {
  change.del(busKey(tripId), etaKey(tripId), passedKey(tripId), ridersKey(tripId));
  change.zrem(liveKey(routeId), tripId);
}

/**
 * The trips that phones already know of. Not from the status in PostgreSQL: when a batch is done
 * again, that has changed already, though no phone was told.
 */
async function findOnMap(redis: Redis, trips: Trip[]) {
  const scores = await Promise.all(
    trips.map((trip) => redis.zscore(liveKey(trip.routeId), trip.id)),
  );
  return new Set(trips.filter((_, index) => scores[index] !== null).map(({ id }) => id));
}

function readPoints(entries: Entry[], log: Context['log']): Received[] {
  return entries.flatMap(([id, fields]) => {
    try {
      const point = streamPoint.parse(JSON.parse(fields?.[1] ?? ''));
      return [{ point, receivedAt: Number(id.split('-')[0]) }];
    } catch {
      // Without its content, which can hold a rider's position.
      log.warn({ id }, 'Skipped an entry that is not a point');
      return [];
    }
  });
}

/**
 * Follows each rider of a trip through the new points. Changes `state`. `mocked` marks the first
 * point of a rider that came from a mock-location app: from then on, to the end of the trip, none of
 * their points counts. They neither move the bus nor put it on the map, and are not kept.
 */
function takeIn(state: TripState, trip: Trip, points: Matched[]) {
  const sign = signOf(trip);
  const sorted = [...points].sort((a, b) => a.at - b.at);
  const watch = (state.watch ??= {});
  return sorted.map((point) => {
    const { userId } = point.point;
    const seen = (watch[userId] ??= {});
    const mocked = point.point.mocked && !seen.mocked;
    if (mocked) seen.mocked = true;
    if (seen.mocked) {
      delete state.riders[userId];
      return { point, verdict: 'mocked' as const, mocked };
    }
    const { verdict, rider } = follow(state.riders[userId], point, point.trust, sign);
    if (rider) state.riders[userId] = rider;
    if (verdict === 'ok' && (trip.lastStopM - point.along) * sign > ARMED_BEYOND_M) {
      state.armed = true;
    }
    return { point, verdict, mocked };
  });
}

const signOf = ({ direction }: Trip): Sign => (direction === 'outbound' ? 1 : -1);

const contextOf = (trip: Trip, { bus }: TripState) => ({
  sign: signOf(trip),
  lengthM: trip.lengthM,
  before: bus,
});

const toRow = ({ point }: Matched) => ({
  tripId: point.tripId,
  userId: point.userId,
  recordedAt: new Date(point.recordedAt),
  location: { lng: point.lng, lat: point.lat },
  accuracyM: point.accuracyM,
  speed: point.speed,
  heading: point.heading,
});
