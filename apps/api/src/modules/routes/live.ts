import type { Db } from '@devbus/db';
import {
  busEta,
  busKey,
  busState,
  dateOf,
  DAY_MS,
  dayOf,
  etaKey,
  liveKey,
  passedKey,
  timetableAt,
  toPosition,
  type Fullness,
  type LiveBus,
} from '@devbus/shared';
import { sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';

/** A live bus, with what the timetable says about its run. */
export type LiveTrip = LiveBus & {
  /** "2026-12-21": the day the timetable runs it. */
  serviceDate: string;
  /** When the timetable has it at a place along the road. Milliseconds since 1970. */
  planned: (along: number) => number;
};

/** How long a crowded report says how full a bus is: people get on and off. */
const CROWDED_FOR = '45 minutes';
/** How long a bus shows that it broke down, unless the trip ends first. */
const BREAKDOWN_FOR = '60 minutes';

/** The live buses of some routes, as the location worker last saw them, with what riders told. */
export async function readLiveBuses(db: Db, redis: Redis, routeIds: string[]): Promise<LiveTrip[]> {
  const onMaps = await Promise.all(routeIds.map((id) => redis.zrange(liveKey(id), 0, -1)));
  const tripIds = onMaps.flat();
  if (tripIds.length === 0) return [];

  const [runs, buses] = await Promise.all([
    db.execute<{
      id: string;
      scheduledTripId: string;
      serviceDate: string;
      departTime: string;
      firstStopM: number;
      fullness: Fullness | null;
      breakdown: boolean;
    }>(sql`
      select
        t.id,
        t.scheduled_trip_id as "scheduledTripId",
        t.service_date::text as "serviceDate",
        s.depart_time::text as "departTime",
        case s.direction when 'outbound' then ends.first else ends.last end as "firstStopM",
        (
          select fullness from reports
          where trip_id = t.id and type = 'crowded'
            and created_at > now() - ${CROWDED_FOR}::interval
          order by created_at desc
          limit 1
        ) as "fullness",
        exists (
          select from reports
          where trip_id = t.id and type = 'breakdown'
            and created_at > now() - ${BREAKDOWN_FOR}::interval
        ) as "breakdown"
      from trips t
      join scheduled_trips s on s.id = t.scheduled_trip_id
      cross join lateral (
        select min(distance_along_m) as first, max(distance_along_m) as last
        from route_stops where route_id = s.route_id
      ) as ends
      where t.id in (select jsonb_array_elements_text(${JSON.stringify(tripIds)}::jsonb)::uuid)`),
    Promise.all(tripIds.map((tripId) => readBus(redis, tripId))),
  ]);

  return buses.flatMap((bus) => {
    const run = runs.find(({ id }) => id === bus?.position.tripId);
    if (!bus || !run) return [];
    const { scheduledTripId, serviceDate, departTime, firstStopM, fullness, breakdown } = run;
    const day = dayOf(serviceDate);
    return [
      {
        ...bus,
        scheduledTripId,
        serviceDate,
        fullness,
        breakdown,
        planned: (along: number) => timetableAt(day, departTime, Math.abs(along - firstStopM)),
      },
    ];
  });
}

/** Undefined when its trip ended a moment ago. */
async function readBus(redis: Redis, tripId: string) {
  const [hash, etas, passedAt] = await Promise.all([
    redis.hgetall(busKey(tripId)),
    redis.hgetall(etaKey(tripId)),
    redis.hgetall(passedKey(tripId)),
  ]);
  if (Object.keys(hash).length === 0) return undefined;
  const bus = busState.parse(hash);
  const times = busEta.shape.etas;
  return {
    routeId: bus.route_id,
    direction: bus.direction,
    status: bus.status,
    position: toPosition(tripId, bus),
    etas: times.parse(etas),
    delayS: bus.delay_s,
    passedAt: times.parse(passedAt),
  };
}

/**
 * The runs of the timetable that need no line of their own, as "scheduledTripId date": a live bus
 * drives them, they were cancelled, or the bus has reached its last stop. A run that went quiet may
 * still come, so it stays.
 */
export async function coveredRuns(db: Db, scheduledTripIds: string[], now: number) {
  if (scheduledTripIds.length === 0) return new Set<string>();
  const ids = JSON.stringify([...new Set(scheduledTripIds)]);
  const rows = await db.execute<{ id: string; date: string }>(sql`
    select scheduled_trip_id as "id", service_date::text as "date"
    from trips
    where scheduled_trip_id in (select jsonb_array_elements_text(${ids}::jsonb)::uuid)
      and service_date >= ${dateOf(now - DAY_MS)}::date
      and (status in ('live', 'cancelled') or (status = 'completed' and end_reason = 'last_stop'))`);
  return new Set(rows.map(({ id, date }) => runKey(id, date)));
}

export const runKey = (scheduledTripId: string, serviceDate: string) =>
  `${scheduledTripId} ${serviceDate}`;
