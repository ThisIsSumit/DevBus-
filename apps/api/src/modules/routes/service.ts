import { schema, type Db } from '@devbus/db';
import { route as routeSchema, type Route } from '@devbus/shared';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';

import { HttpError, notBuilt } from '../../errors';

const { routes, routeStops, scheduledTrips, stops } = schema;

/** All active routes, with their shapes and stops. Those with the most buses come first. */
export const listRoutes = (db: Db) => readRoutes(db);

/** One route with its shape and stops. */
export async function getRoute(db: Db, routeId: string) {
  const [route] = await readRoutes(db, routeId);
  if (!route) throw new HttpError('not_found', 'There is no such route');
  return route;
}

/** Live buses and ETAs on a route. */
export async function getLiveBuses(_routeId: string) {
  return notBuilt();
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
