import { schema } from '@devbus/db';
import { busKey, liveKey, POINTS_STREAM, streamPoint, type BusState } from '@devbus/shared';
import type { ChainableCommander } from 'ioredis';

import type { Context } from '../worker';

import { matchPoints, placeOnRoad, type Matched, type Received, type Trip } from './match';
import { merge, type Bus } from './merge';
import { follow, type Rider, type Sign, type Verdict } from './riders';
import { arrive, endSilent, findSilent, goLive, SILENT_MS } from './trips';

export const GROUP = 'location';

/** What Redis returns: the id, which starts with the time it was added, and names with values. */
export type Entry = [id: string, fields: string[] | null];

/** Where the riders of a trip are, kept between batches and restarts. Deleted with the trip. */
const ridersKey = (tripId: string) => `riders:${tripId}`;
/** Longer than any silence, in case a trip is never ended. */
const KEPT_S = 60 * 60;

type TripState = {
  riders: Record<string, Rider>;
  bus?: Pick<Bus, 'at' | 'along'>;
  /** Has been far enough from the last stop for the trip to end there. */
  armed?: boolean;
};

/** The app stops sharing this close to a stop, so no later point comes. */
const ARRIVED_M = 150;
const ARMED_BEYOND_M = 300;

/**
 * Turns a batch of points into bus positions. First PostgreSQL, then Redis together with the
 * acknowledgement, so a batch that fails halfway can simply be done again.
 */
export async function processEntries({ db, redis, log }: Context, entries: Entry[], now: number) {
  const matched = await matchPoints(db, readPoints(entries, log));
  const trips = Map.groupBy(matched, ({ trip }) => trip.id);
  const ids = [...trips.keys()];
  const saved = ids.length > 0 ? await redis.mget(ids.map(ridersKey)) : [];

  const keep: Matched[] = [];
  const counts: Partial<Record<Verdict, number>> = {};
  const updates = [...trips.values()].map((points, index) => {
    const { trip } = points[0]!;
    const state: TripState = JSON.parse(saved[index] ?? '{"riders":{}}');
    let firstAt = Infinity;
    for (const { point, verdict } of takeIn(state, trip, points)) {
      counts[verdict] = (counts[verdict] ?? 0) + 1;
      if (verdict === 'ok' || verdict === 'late') keep.push(point);
      if (verdict === 'ok') firstAt = Math.min(firstAt, point.at);
    }
    const bus = trip.over ? undefined : merge(Object.values(state.riders), contextOf(trip, state));
    // The last points of a long stretch without signal say nothing about now.
    const live = bus && now - bus.at < SILENT_MS ? bus : undefined;
    if (live) state.bus = { at: live.at, along: live.along };
    const left = live ? (trip.lastStopM - live.along) * signOf(trip) : Infinity;
    const arrived = state.armed === true && left <= ARRIVED_M;
    return { trip, state, live, arrived, firstAt: Math.min(firstAt, live?.at ?? firstAt) };
  });

  const moving = updates.flatMap(({ trip, live, arrived }) =>
    live && !arrived ? [{ trip, bus: live }] : [],
  );
  const places = await placeOnRoad(
    db,
    moving.map(({ trip, bus }) => ({ ...trip, along: bus.along })),
  );

  await db.transaction(async (tx) => {
    if (keep.length > 0) {
      await tx.insert(schema.locationPoints).values(keep.map(toRow)).onConflictDoNothing();
    }
    for (const { trip, live, arrived, firstAt } of updates) {
      if (live && trip.status !== 'live') await goLive(tx, trip.id, firstAt);
      if (live && arrived) await arrive(tx, trip.id, live.at);
    }
  });

  const change = redis.multi();
  for (const { trip, state, arrived } of updates) {
    if (trip.over || arrived) forget(change, trip.id, trip.routeId);
    else change.set(ridersKey(trip.id), JSON.stringify(state), 'EX', KEPT_S);
  }
  moving.forEach(({ trip, bus }, index) => {
    const { lat, lng, heading } = places[index]!;
    const hash: Record<keyof BusState, string | number> = {
      route_id: trip.routeId,
      direction: trip.direction,
      lat,
      lng,
      distance_along_m: Math.round(bus.along),
      speed: Number(bus.speed.toFixed(2)),
      heading: heading === null ? '' : Math.round(heading),
      sharers: bus.sharers,
      confidence: Number(bus.confidence.toFixed(3)),
      updated_at: new Date(bus.at).toISOString(),
    };
    change.hset(busKey(trip.id), hash).expire(busKey(trip.id), KEPT_S);
    change.geoadd(liveKey(trip.routeId), lng, lat, trip.id);
  });
  if (entries.length > 0) {
    const done = entries.map(([id]) => id);
    // Deleted too: where a rider was is not kept longer than it is needed.
    change.xack(POINTS_STREAM, GROUP, ...done).xdel(POINTS_STREAM, ...done);
  }
  for (const [error] of (await change.exec()) ?? []) if (error) throw error;
  log.debug({ ...counts, unknown: entries.length - matched.length }, 'points');
}

/** Completes the trips that nobody has sent a point of for 10 minutes. */
export async function endSilentTrips({ db, redis, log }: Context, now: number) {
  const silent = await findSilent(db, now);
  if (silent.length === 0) return;
  // First off the map: if this stops halfway, the next check finds the same trips again.
  const change = redis.multi();
  for (const { id, routeId } of silent) forget(change, id, routeId);
  for (const [error] of (await change.exec()) ?? []) if (error) throw error;
  const ids = silent.map(({ id }) => id);
  await endSilent(db, ids);
  log.info({ trips: ids }, 'ended after silence');
}

function forget(change: ChainableCommander, tripId: string, routeId: string) {
  change.del(busKey(tripId), ridersKey(tripId)).zrem(liveKey(routeId), tripId);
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

/** Follows each rider of a trip through the new points. Changes `state`. */
function takeIn(state: TripState, trip: Trip, points: Matched[]) {
  const sign = signOf(trip);
  const sorted = [...points].sort((a, b) => a.at - b.at);
  return sorted.map((point) => {
    const { userId } = point.point;
    const { verdict, rider } = follow(state.riders[userId], point, point.trust, sign);
    if (rider) state.riders[userId] = rider;
    if (verdict === 'ok' && (trip.lastStopM - point.along) * sign > ARMED_BEYOND_M) {
      state.armed = true;
    }
    return { point, verdict };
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
