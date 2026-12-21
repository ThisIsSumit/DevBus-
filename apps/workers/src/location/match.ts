import { schema, type Db } from '@devbus/db';
import type { Direction, StreamPoint, TripStatus, UsualDelay } from '@devbus/shared';
import { inArray, sql } from 'drizzle-orm';

import type { RouteStop } from '../eta/predict';

import type { Placed } from './riders';

export type Trip = {
  id: string;
  status: TripStatus;
  /** After a silence it can go live again. After anything else it cannot. */
  over: boolean;
  routeId: string;
  direction: Direction;
  lengthM: number;
  /** The first and last stop in this direction, in metres along the shape. */
  firstStopM: number;
  lastStopM: number;
  scheduledTripId: string;
  /** "2026-12-21" */
  serviceDate: string;
  /** "08:30:00", India time, from the first stop in this direction. */
  departTime: string;
} & UsualDelay;

export type Matched = Placed & { trip: Trip; point: StreamPoint; trust: number };

/** A point and when the API received it. */
export type Received = { point: StreamPoint; receivedAt: number };

/**
 * Finds the place of each point on the road of its trip. The distances are measured like those of
 * the stops: see apps/api/seed/seedRoute.ts. Points of an account that was deleted drop out here.
 */
export async function matchPoints(db: Db, received: Received[]): Promise<Matched[]> {
  if (received.length === 0) return [];
  const points = received.map(({ point }, n) => ({
    n,
    trip_id: point.tripId,
    user_id: point.userId,
    lng: point.lng,
    lat: point.lat,
  }));
  const rows = await db.execute<
    { n: number; along: number; off: number; trust: number } & Omit<Trip, 'id'>
  >(sql`
    select
      p.n,
      t.status,
      t.status = 'cancelled' or (t.status = 'completed' and t.end_reason is distinct from 'silence')
        as "over",
      r.id as "routeId",
      s.direction,
      r.length_m as "lengthM",
      case s.direction when 'outbound' then ends.first else ends.last end as "firstStopM",
      case s.direction when 'outbound' then ends.last else ends.first end as "lastStopM",
      s.id as "scheduledTripId",
      t.service_date::text as "serviceDate",
      s.depart_time::text as "departTime",
      s.typical_delay_s as "typicalDelayS",
      s.delay_samples as "delaySamples",
      rider.trust_score as "trust",
      ST_Distance(r.shape::geography, place::geography) as "off",
      ST_Length(
        ST_LineSubstring(r.shape, 0, ST_LineLocatePoint(r.shape, place))::geography
      ) as "along"
    from jsonb_to_recordset(${JSON.stringify(points)}::jsonb)
      as p(n int, trip_id uuid, user_id uuid, lng float8, lat float8)
    cross join lateral ST_SetSRID(ST_MakePoint(p.lng, p.lat), 4326) as place
    join trips t on t.id = p.trip_id
    join scheduled_trips s on s.id = t.scheduled_trip_id
    join routes r on r.id = s.route_id
    cross join lateral (
      select min(distance_along_m) as first, max(distance_along_m) as last
      from route_stops where route_id = r.id
    ) as ends
    join lateral (
      select trust_score from trip_riders
      where trip_id = t.id and user_id = p.user_id
      order by joined_at desc limit 1
    ) as rider on true
    order by p.n`);

  return rows.map(({ n, along, off, trust, ...trip }) => {
    const { point, receivedAt } = received[n]!;
    return {
      trip: { id: point.tripId, ...trip },
      point,
      trust,
      along,
      off,
      // A phone whose clock is ahead would otherwise always seem to have the newest place.
      at: Math.min(Date.parse(point.recordedAt), receivedAt),
      accuracyM: point.accuracyM,
      speed: point.speed,
    };
  });
}

/** The stops of some routes, by route id. */
export async function stopsOf(db: Db, routeIds: string[]): Promise<Map<string, RouteStop[]>> {
  if (routeIds.length === 0) return new Map();
  const { routeStops } = schema;
  const rows = await db
    .select({
      routeId: routeStops.routeId,
      stopId: routeStops.stopId,
      along: routeStops.distanceAlongM,
    })
    .from(routeStops)
    .where(inArray(routeStops.routeId, routeIds));
  return Map.groupBy(rows, ({ routeId }) => routeId);
}

export type OnRoad = { routeId: string; direction: Direction; along: number };

/** Half the piece of road that tells which way the bus is facing. */
const HEADING_M = 15;

/** The other way round: where on the map a distance along the road is. In the same order. */
export async function placeOnRoad(db: Db, buses: OnRoad[]) {
  if (buses.length === 0) return [];
  const list = buses.map(({ routeId, direction, along }, n) => ({
    n,
    route_id: routeId,
    sign: direction === 'outbound' ? 1 : -1,
    along,
  }));
  const at = (metres: ReturnType<typeof sql>) =>
    sql`ST_LineInterpolatePoint(road.line, least(greatest((${metres}) / road.metres, 0), 1))`;
  return db.execute<{ lat: number; lng: number; heading: number | null }>(sql`
    select
      ST_Y(here::geometry) as "lat",
      ST_X(here::geometry) as "lng",
      degrees(ST_Azimuth(behind, ahead)) as "heading"
    from jsonb_to_recordset(${JSON.stringify(list)}::jsonb)
      as b(n int, route_id uuid, sign int, along float8)
    join routes r on r.id = b.route_id
    cross join lateral (
      select r.shape::geography as line, ST_Length(r.shape::geography) as metres
    ) as road
    cross join lateral ${at(sql`b.along`)} as here
    cross join lateral ${at(sql`b.along - b.sign * ${HEADING_M}`)} as behind
    cross join lateral ${at(sql`b.along + b.sign * ${HEADING_M}`)} as ahead
    order by b.n`);
}
