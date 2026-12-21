import { schema, settleHelped, type Db } from '@devbus/db';
import { and, eq, inArray, isNull, ne, sql } from 'drizzle-orm';

const { tripRiders, trips } = schema;

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** No point for this long: the trip is over, or nobody on the bus is sharing any more. */
export const SILENT_MS = 10 * 60_000;

/** A trip goes live with its first point, and again with the first one after a silence. */
export async function goLive(tx: Tx, tripId: string, at: number) {
  await tx
    .update(trips)
    .set({
      status: 'live',
      startedAt: sql`coalesce(${trips.startedAt}, ${new Date(at).toISOString()})`,
      endedAt: null,
      endReason: null,
    })
    .where(and(eq(trips.id, tripId), ne(trips.status, 'cancelled')));
}

/** The bus is at its last stop, so everyone on it has arrived. False when it had already. */
export async function arrive(tx: Tx, tripId: string, at: number) {
  const endedAt = new Date(at);
  const ended = await tx
    .update(trips)
    .set({ status: 'completed', endedAt, endReason: 'last_stop' })
    .where(and(eq(trips.id, tripId), eq(trips.status, 'live')))
    .returning({ id: trips.id });
  await tx
    .update(tripRiders)
    .set({ leftAt: endedAt })
    .where(and(eq(tripRiders.tripId, tripId), isNull(tripRiders.leftAt)));
  // Everyone on it is done: count the people each of them helped.
  await settleHelped(tx, { tripId });
  return ended.length > 0;
}

/** Live trips without a believed point in the last 10 minutes. */
export async function findSilent(db: Db, now: number) {
  const since = new Date(now - SILENT_MS).toISOString();
  return db.execute<{ id: string; routeId: string }>(sql`
    select t.id, s.route_id as "routeId"
    from trips t
    join scheduled_trips s on s.id = t.scheduled_trip_id
    cross join lateral (
      select max(recorded_at) as at from location_points where trip_id = t.id
    ) as last
    where t.status = 'live' and coalesce(last.at, t.started_at) < ${since}`);
}

/** The riders stay on the trip: when their signal comes back, so does the bus. */
export async function endSilent(db: Db, tripIds: string[]) {
  await db
    .update(trips)
    .set({
      status: 'completed',
      endReason: 'silence',
      endedAt: sql`coalesce(
        (select max(recorded_at) from location_points where trip_id = ${trips.id}),
        ${trips.startedAt}
      )`,
    })
    .where(and(inArray(trips.id, tripIds), eq(trips.status, 'live')));
}
