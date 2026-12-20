import { createHash } from 'node:crypto';

import { schema, type Db } from '@devbus/db';
import { and, eq, inArray, notExists, notInArray, sql } from 'drizzle-orm';

import type { Road, Timetable } from './files';

const { routes, routeStops, scheduledTrips, segmentTimes, stopAlerts, stops, trips } = schema;

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** A stop further from the road than this is a mistake in the file. */
const MAX_OFF_ROAD_M = 100;

export type SeededRoute = {
  code: string;
  lengthM: number;
  stops: { nameEn: string; distanceAlongM: number; offRoadM: number }[];
  departures: number;
};

/**
 * Saves a road as one route that buses use both ways, with its stops and timetable. Can be run
 * again after the files change: what stays keeps its id, and what is gone is removed.
 */
export function seedRoute(db: Db, road: Road, timetable: Timetable): Promise<SeededRoute> {
  return db.transaction(async (tx) => {
    const stopIds = new Map(road.stops.map(({ id }) => [stableId(`stop ${id}`), id]));
    for (const { id, ...stop } of road.stops) {
      await tx
        .insert(stops)
        .values({ id: stableId(`stop ${id}`), ...stop })
        .onConflictDoUpdate({ target: stops.id, set: stop });
    }
    const before = await tx
      .selectDistinct({ id: routeStops.stopId })
      .from(routeStops)
      .innerJoin(routes, eq(routes.id, routeStops.routeId))
      .where(eq(routes.code, codeOf(timetable)));

    const seeded = await seedRoad(tx, road, timetable, [...stopIds.keys()]);
    await removeUnused(
      tx,
      before.map(({ id }) => id).filter((id) => !stopIds.has(id)),
    );
    return seeded;
  });
}

async function seedRoad(
  tx: Tx,
  road: Road,
  timetable: Timetable,
  stopIds: string[],
): Promise<SeededRoute> {
  const { start, end, note, departures } = timetable;
  const code = codeOf(timetable);
  const values = {
    nameEn: `${start.en} ↔ ${end.en}`,
    nameHi: `${start.hi} ↔ ${end.hi}`,
    shape: road.shape,
  };
  await tx
    .insert(routes)
    .values({ id: stableId(`route ${code}`), code, lengthM: 0, ...values })
    .onConflictDoUpdate({ target: routes.code, set: values });
  const [route] = await tx
    .update(routes)
    .set({ lengthM: sql`round(ST_Length(${routes.shape}::geography))` })
    .where(eq(routes.code, code))
    .returning({ id: routes.id, lengthM: routes.lengthM });
  if (!route) throw new Error(`Route ${code} was not saved`);

  // The nearest place on the road, then the metres of road up to there.
  const place = sql`ST_LineLocatePoint(${routes.shape}, ${stops.location})`;
  const along = sql<number>`
    round(ST_Length(ST_LineSubstring(${routes.shape}, 0, ${place})::geography))::int`;
  const placed = await tx
    .select({
      id: stops.id,
      nameEn: stops.nameEn,
      distanceAlongM: along.as('along'),
      offRoadM: sql<number>`
        round(ST_Distance(${routes.shape}::geography, ${stops.location}::geography))::int`,
    })
    .from(stops)
    .innerJoin(routes, eq(routes.id, route.id))
    .where(inArray(stops.id, stopIds))
    .orderBy(sql`along`);

  const lost = placed.filter(({ offRoadM }) => offRoadM > MAX_OFF_ROAD_M);
  if (lost.length > 0) {
    const list = lost.map(({ nameEn, offRoadM }) => `${nameEn} (${offRoadM} m)`).join(', ');
    throw new Error(`Too far from the road, at most ${MAX_OFF_ROAD_M} m: ${list}`);
  }

  await tx.delete(routeStops).where(eq(routeStops.routeId, route.id));
  await tx.insert(routeStops).values(
    placed.map(({ id, distanceAlongM }, index) => ({
      routeId: route.id,
      stopId: id,
      seq: index + 1,
      distanceAlongM,
    })),
  );

  const rows = departures.flatMap(({ direction, daysOfWeek, times }) =>
    times.map((departTime) => ({
      id: stableId(`departure ${code} ${direction} ${departTime} ${daysOfWeek.join()}`),
      routeId: route.id,
      direction,
      departTime,
      daysOfWeek,
      operatorNote: note,
    })),
  );
  for (const row of rows) {
    await tx
      .insert(scheduledTrips)
      .values(row)
      .onConflictDoUpdate({ target: scheduledTrips.id, set: { operatorNote: note } });
  }
  // Departures that a bus has already run stay, as its trips point to them.
  await tx.delete(scheduledTrips).where(
    and(
      eq(scheduledTrips.routeId, route.id),
      notInArray(
        scheduledTrips.id,
        rows.map(({ id }) => id),
      ),
      notExists(tx.select().from(trips).where(eq(trips.scheduledTripId, scheduledTrips.id))),
    ),
  );
  return { code, lengthM: route.lengthM, stops: placed, departures: rows.length };
}

/** Deletes stops that were taken out of the file, unless something else still needs them. */
async function removeUnused(tx: Tx, ids: string[]) {
  if (ids.length === 0) return;
  const { fromStop, toStop } = segmentTimes;
  await tx.delete(stops).where(
    and(
      inArray(stops.id, ids),
      notExists(tx.select().from(routeStops).where(eq(routeStops.stopId, stops.id))),
      notExists(tx.select().from(stopAlerts).where(eq(stopAlerts.stopId, stops.id))),
      notExists(
        tx
          .select()
          .from(segmentTimes)
          .where(sql`${stops.id} in (${fromStop}, ${toStop})`),
      ),
    ),
  );
}

const codeOf = ({ start, end }: Timetable) => `${start.code}-${end.code}`;

/** The same text always gives the same id, so seeding again updates rows instead of adding them. */
export function stableId(text: string) {
  const hex = createHash('sha256').update(`devbus ${text}`).digest('hex');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `8${hex.slice(13, 16)}`,
    `8${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join('-');
}
