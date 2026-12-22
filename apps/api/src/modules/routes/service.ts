import { schema, type Db } from '@devbus/db';
import {
  confidenceOf,
  dateOf,
  DAY_MS,
  route as routeSchema,
  runsAround,
  timetableAt,
  usualDelayS,
  type Route,
  type RouteLive,
  type ScheduledRun,
  type Timetable,
} from '@devbus/shared';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { z } from 'zod';

import { HttpError } from '../../errors';

import { coveredRuns, readLiveBuses, runKey } from './live';

const { routes, routeStops, scheduledTrips, stops } = schema;

/** All active routes, with their shapes and stops. Those with the most buses come first. */
export const listRoutes = (db: Db) => readRoutes(db);

/**
 * Every departure of the active routes, with its usual delay: the phone keeps it, to show the
 * timetable's buses without a network.
 */
export async function getTimetable(db: Db): Promise<Timetable> {
  const rows = await db
    .select({
      id: scheduledTrips.id,
      routeId: scheduledTrips.routeId,
      direction: scheduledTrips.direction,
      departTime: scheduledTrips.departTime,
      daysOfWeek: scheduledTrips.daysOfWeek,
      operatorNote: scheduledTrips.operatorNote,
      typicalDelayS: scheduledTrips.typicalDelayS,
      delaySamples: scheduledTrips.delaySamples,
    })
    .from(scheduledTrips)
    .innerJoin(routes, and(eq(routes.id, scheduledTrips.routeId), eq(routes.active, true)))
    .orderBy(asc(scheduledTrips.routeId), asc(scheduledTrips.departTime));
  // "08:30:00" in the database.
  return { departures: rows.map((row) => ({ ...row, departTime: row.departTime.slice(0, 5) })) };
}

/** One route with its shape and stops. */
export async function getRoute(db: Db, routeId: string) {
  const [route] = await readRoutes(db, routeId);
  if (!route) throw new HttpError('not_found', 'There is no such route');
  return route;
}

/**
 * Live buses and the timetable's runs that nobody shares, in the order the timetable has them
 * leave. A run of the next 24 hours is listed until it should have reached its last stop.
 */
export async function getRouteLive(
  db: Db,
  redis: Redis,
  routeId: string,
  now: number,
): Promise<RouteLive> {
  const stopsOnRoute = await db
    .select({ id: routeStops.stopId, distanceAlongM: routeStops.distanceAlongM })
    .from(routeStops)
    .innerJoin(routes, and(eq(routes.id, routeStops.routeId), eq(routes.active, true)))
    .where(eq(routeStops.routeId, routeId))
    .orderBy(asc(routeStops.seq));
  if (stopsOnRoute.length === 0) throw new HttpError('not_found', 'There is no such route');
  const [buses, departures] = await Promise.all([
    readLiveBuses(db, redis, [routeId]),
    db
      .select({
        id: scheduledTrips.id,
        direction: scheduledTrips.direction,
        departTime: scheduledTrips.departTime,
        daysOfWeek: scheduledTrips.daysOfWeek,
        typicalDelayS: scheduledTrips.typicalDelayS,
        delaySamples: scheduledTrips.delaySamples,
      })
      .from(scheduledTrips)
      .where(eq(scheduledTrips.routeId, routeId)),
  ]);
  const covered = await coveredRuns(
    db,
    departures.map(({ id }) => id),
    now,
  );

  const runs = departures.flatMap((departure) => {
    const stopsInOrder =
      departure.direction === 'outbound' ? stopsOnRoute : [...stopsOnRoute].reverse();
    const firstM = stopsInOrder[0]!.distanceAlongM;
    const delayS = usualDelayS(departure);
    return runsAround(departure.daysOfWeek, now).flatMap((day) => {
      const serviceDate = dateOf(day);
      if (covered.has(runKey(departure.id, serviceDate))) return [];
      const expected = (along: number) =>
        timetableAt(day, departure.departTime, Math.abs(along - firstM)) + (delayS ?? 0) * 1000;
      const departs = expected(firstM);
      const arrives = expected(stopsInOrder.at(-1)!.distanceAlongM);
      if (arrives < now || departs >= now + DAY_MS) return [];
      const run: ScheduledRun = {
        source: 'scheduled',
        confidence: 'scheduled',
        scheduledTripId: departure.id,
        routeId,
        direction: departure.direction,
        serviceDate,
        departsAt: new Date(departs).toISOString(),
        delayS,
        etas: Object.fromEntries(
          stopsInOrder.map(({ id, distanceAlongM }) => [
            id,
            new Date(expected(distanceAlongM)).toISOString(),
          ]),
        ),
      };
      return [{ leaves: departs - (delayS ?? 0) * 1000, trip: run }];
    });
  });
  const live = buses.map(({ planned, serviceDate: _date, ...bus }) => {
    const firstM = (bus.direction === 'outbound' ? stopsOnRoute[0] : stopsOnRoute.at(-1))!;
    return {
      leaves: planned(firstM.distanceAlongM),
      trip: { ...bus, source: 'live' as const, confidence: confidenceOf(bus.position) },
    };
  });
  return { trips: [...live, ...runs].sort((a, b) => a.leaves - b.leaves).map(({ trip }) => trip) };
}

const line = z.object({ coordinates: z.array(z.tuple([z.number(), z.number()])) });

async function readRoutes(db: Db, routeId?: string): Promise<Route[]> {
  const chosen = and(eq(routes.active, true), routeId ? eq(routes.id, routeId) : undefined);
  const [roads, calls] = await Promise.all([
    db
      .select({
        id: routes.id,
        code: routes.code,
        nameEn: routes.nameEn,
        nameHi: routes.nameHi,
        // Six decimals are about 10 cm.
        shape: sql<string>`ST_AsGeoJSON(${routes.shape}, 6)`,
        lengthM: routes.lengthM,
      })
      .from(routes)
      .where(chosen)
      .orderBy(
        desc(db.$count(scheduledTrips, eq(scheduledTrips.routeId, routes.id))),
        asc(routes.nameEn),
      ),
    db
      .select({
        routeId: routeStops.routeId,
        id: stops.id,
        nameEn: stops.nameEn,
        nameHi: stops.nameHi,
        location: stops.location,
        distanceAlongM: routeStops.distanceAlongM,
      })
      .from(routeStops)
      .innerJoin(stops, eq(stops.id, routeStops.stopId))
      .innerJoin(routes, eq(routes.id, routeStops.routeId))
      .where(chosen)
      .orderBy(asc(routeStops.seq)),
  ]);

  return roads.map(({ shape, ...road }) => {
    const [startEn, endEn] = road.nameEn.split(' ↔ ');
    const [startHi, endHi] = road.nameHi.split(' ↔ ');
    // Checked, so a route saved with a bad name fails here and not on every phone.
    return routeSchema.parse({
      ...road,
      start: { en: startEn, hi: startHi },
      end: { en: endEn, hi: endHi },
      shape: line.parse(JSON.parse(shape)).coordinates.map(([lng, lat]) => ({ lat, lng })),
      stops: calls
        .filter((call) => call.routeId === road.id)
        .map(({ routeId: _, location, ...stop }) => ({ ...stop, ...location })),
    });
  });
}
