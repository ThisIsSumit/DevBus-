import { schema, type Db } from '@devbus/db';
import {
  confidenceOf,
  type NearbyQuery,
  type NearbyStop,
  type StopArrival,
  type StopArrivals,
} from '@devbus/shared';
import { and, eq, sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';

import { HttpError } from '../../errors';
import { coveredRuns, readLiveBuses, runKey } from '../routes/live';

import { nextArrivals } from './timetable';

const { routes, routeStops, scheduledTrips, stops } = schema;

const NEARBY_M = 2000;
/** More than 2 km anywhere in India. In degrees, as the index on stops.location is. */
const NEARBY_DEGREES = 0.03;

/** Stops within 2 km, nearest first. */
export async function findNearby(db: Db, { lat, lng }: NearbyQuery): Promise<NearbyStop[]> {
  const here = sql`ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)`;
  const distance = sql<number>`ST_Distance(${stops.location}::geography, ${here}::geography)`;
  const rows = await db
    .select({
      id: stops.id,
      nameEn: stops.nameEn,
      nameHi: stops.nameHi,
      location: stops.location,
      distance,
    })
    .from(stops)
    .where(
      and(
        sql`ST_DWithin(${stops.location}, ${here}, ${NEARBY_DEGREES})`,
        sql`${distance} <= ${NEARBY_M}`,
      ),
    )
    .orderBy(distance);
  return rows.map(({ location, distance: metres, ...stop }) => ({
    ...stop,
    ...location,
    distanceM: Math.round(metres),
  }));
}

/**
 * Next buses at a stop in the next 24 hours, soonest first: the live ones with their predicted
 * time, and the timetable's runs that nobody shares, with their usual delay.
 */
export async function getArrivals(
  db: Db,
  redis: Redis,
  stopId: string,
  now: number,
): Promise<StopArrivals> {
  if ((await db.$count(stops, eq(stops.id, stopId))) === 0) {
    throw new HttpError('not_found', 'There is no such stop');
  }
  const ends = db
    .select({
      routeId: routeStops.routeId,
      first: sql<number>`min(${routeStops.distanceAlongM})`.as('first'),
      last: sql<number>`max(${routeStops.distanceAlongM})`.as('last'),
    })
    .from(routeStops)
    .groupBy(routeStops.routeId)
    .as('ends');
  const departures = await db
    .select({
      scheduledTripId: scheduledTrips.id,
      routeId: scheduledTrips.routeId,
      direction: scheduledTrips.direction,
      departTime: scheduledTrips.departTime,
      daysOfWeek: scheduledTrips.daysOfWeek,
      typicalDelayS: scheduledTrips.typicalDelayS,
      delaySamples: scheduledTrips.delaySamples,
      distanceAlongM: routeStops.distanceAlongM,
      startsAtM: sql<number>`
        case ${scheduledTrips.direction} when 'outbound' then ${ends.first} else ${ends.last} end`,
    })
    .from(routeStops)
    .innerJoin(routes, and(eq(routes.id, routeStops.routeId), eq(routes.active, true)))
    .innerJoin(scheduledTrips, eq(scheduledTrips.routeId, routes.id))
    .innerJoin(ends, eq(ends.routeId, routes.id))
    .where(eq(routeStops.stopId, stopId));

  const here = new Map(departures.map(({ routeId, distanceAlongM }) => [routeId, distanceAlongM]));
  const [buses, covered] = await Promise.all([
    readLiveBuses(db, redis, [...here.keys()]),
    coveredRuns(
      db,
      departures.map(({ scheduledTripId }) => scheduledTripId),
      now,
    ),
  ]);

  const live = buses.flatMap((bus): StopArrival[] => {
    const eta = bus.etas[stopId];
    const along = here.get(bus.routeId);
    // A bus that has gone by is no longer coming.
    if (!eta || along === undefined) return [];
    const planned = bus.planned(along);
    return [
      {
        source: 'live',
        confidence: confidenceOf(bus.position),
        tripId: bus.position.tripId,
        scheduledTripId: bus.scheduledTripId,
        routeId: bus.routeId,
        direction: bus.direction,
        serviceDate: bus.serviceDate,
        time: eta,
        timetableTime: new Date(planned).toISOString(),
        delayS: Math.round((Date.parse(eta) - planned) / 1000),
      },
    ];
  });
  const scheduled = nextArrivals(departures, now).flatMap((arrival): StopArrival[] =>
    covered.has(runKey(arrival.scheduledTripId, arrival.serviceDate))
      ? []
      : [{ ...arrival, source: 'scheduled', confidence: 'scheduled' }],
  );
  return {
    arrivals: [...live, ...scheduled].sort((a, b) => Date.parse(a.time) - Date.parse(b.time)),
  };
}
