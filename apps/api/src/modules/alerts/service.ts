import { schema, type Db } from '@devbus/db';
import {
  alertFiredKey,
  clockAt,
  runOf,
  type alertBody,
  type AlertList,
  type RepeatingAlert,
  type SnoozeBody,
  type StopAlert,
  type TripAlert,
} from '@devbus/shared';
import { and, desc, eq, inArray, isNotNull, or, sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import type { z } from 'zod';

import { HttpError } from '../../errors';

const { routes, routeStops, scheduledTrips, stopAlerts, trips } = schema;

type NewAlert = z.infer<typeof alertBody>;
type Row = typeof stopAlerts.$inferSelect;

/** A trip that may still be on the road: a bus that went silent can come back. */
const running = or(inArray(trips.status, ['scheduled', 'live']), eq(trips.endReason, 'silence'));

/**
 * Saves an alert. For a bus, a second one for the same stop changes the first, and arms it again.
 * The stop must be on the bus's route.
 */
export async function createAlert(db: Db, userId: string, body: NewAlert): Promise<StopAlert> {
  const departure =
    'tripId' in body
      ? await db
          .select({ id: scheduledTrips.id, routeId: scheduledTrips.routeId })
          .from(trips)
          .innerJoin(scheduledTrips, eq(scheduledTrips.id, trips.scheduledTripId))
          .where(and(eq(trips.id, body.tripId), running))
      : await db
          .select({ id: scheduledTrips.id, routeId: scheduledTrips.routeId })
          .from(scheduledTrips)
          .innerJoin(routes, and(eq(routes.id, scheduledTrips.routeId), eq(routes.active, true)))
          .where(eq(scheduledTrips.id, body.scheduledTripId));
  const routeId = departure[0]?.routeId;
  if (!routeId) throw new HttpError('not_found', 'This bus does not run now');
  const onRoute = and(eq(routeStops.routeId, routeId), eq(routeStops.stopId, body.stopId));
  if ((await db.$count(routeStops, onRoute)) === 0) {
    throw new HttpError('invalid_request', 'stopId: This bus does not stop there');
  }

  const { stopId, minutesBefore, tellIfLate } = body;
  if ('tripId' in body) {
    const [row] = await db
      .insert(stopAlerts)
      .values({ userId, tripId: body.tripId, stopId, minutesBefore, tellIfLate })
      .onConflictDoUpdate({
        target: [stopAlerts.userId, stopAlerts.tripId, stopAlerts.stopId],
        set: { minutesBefore, tellIfLate, enabled: true, firedAt: null, snoozedUntil: null },
      })
      .returning();
    return tripAlertOf(row!, routeId);
  }
  const [row] = await db
    .insert(stopAlerts)
    .values({
      userId,
      scheduledTripId: body.scheduledTripId,
      stopId,
      minutesBefore,
      tellIfLate,
      daysOfWeek: [...new Set(body.daysOfWeek)].sort(),
      label: body.label,
    })
    .returning();
  const [alert] = await repeatingAlerts(db, eq(stopAlerts.id, row!.id));
  return alert!;
}

/** The rider's alerts: for buses that may still come, then those that repeat. */
export async function listAlerts(db: Db, userId: string): Promise<AlertList> {
  const forTrips = await db
    .select({ alert: stopAlerts, routeId: scheduledTrips.routeId })
    .from(stopAlerts)
    .innerJoin(trips, eq(trips.id, stopAlerts.tripId))
    .innerJoin(scheduledTrips, eq(scheduledTrips.id, trips.scheduledTripId))
    .where(and(eq(stopAlerts.userId, userId), running))
    .orderBy(desc(stopAlerts.createdAt));
  const repeating = await repeatingAlerts(db, eq(stopAlerts.userId, userId));
  return {
    alerts: [...forTrips.map(({ alert, routeId }) => tripAlertOf(alert, routeId)), ...repeating],
  };
}

/** Turns a repeating alert on or off. */
export async function setAlertEnabled(db: Db, userId: string, alertId: string, enabled: boolean) {
  const own = and(
    eq(stopAlerts.id, alertId),
    eq(stopAlerts.userId, userId),
    isNotNull(stopAlerts.scheduledTripId),
  );
  const changed = await db.update(stopAlerts).set({ enabled }).where(own).returning();
  if (changed.length === 0) throw new HttpError('not_found', 'There is no such repeating alert');
  const [alert] = await repeatingAlerts(db, eq(stopAlerts.id, alertId));
  return alert!;
}

/**
 * Goes off again for that bus in a few minutes, as the app's Snooze button asks. For a bus that has
 * gone by the stop in the meantime it stays quiet: there is no ETA left to tell.
 */
export async function snoozeAlert(
  db: Db,
  redis: Redis,
  userId: string,
  alertId: string,
  { tripId, minutes }: SnoozeBody,
) {
  const [trip] = await db
    .select({ scheduledTripId: trips.scheduledTripId, serviceDate: trips.serviceDate })
    .from(trips)
    .where(eq(trips.id, tripId));
  const own = and(eq(stopAlerts.id, alertId), eq(stopAlerts.userId, userId));
  const snoozedUntil = new Date(Date.now() + minutes * 60_000);
  const [alert] = trip
    ? await db
        .update(stopAlerts)
        // A trip alert also says in the database that it went off; a repeating one only in Redis.
        .set({ snoozedUntil, firedAt: null })
        .where(
          and(
            own,
            or(eq(stopAlerts.tripId, tripId), eq(stopAlerts.scheduledTripId, trip.scheduledTripId)),
          ),
        )
        .returning({ id: stopAlerts.id })
    : [];
  if (!alert || !trip) throw new HttpError('not_found', 'There is no such alert for this bus');
  await redis.del(alertFiredKey(alertId, runOf(trip.scheduledTripId, trip.serviceDate)));
  return { snoozedUntil: snoozedUntil.toISOString() };
}

/** Deletes one of the rider's own alerts. Deleting it again changes nothing. */
export async function deleteAlert(db: Db, userId: string, alertId: string) {
  await db.delete(stopAlerts).where(and(eq(stopAlerts.id, alertId), eq(stopAlerts.userId, userId)));
}

function tripAlertOf(row: Row, routeId: string): TripAlert {
  return {
    kind: 'trip',
    id: row.id,
    tripId: row.tripId!,
    routeId,
    stopId: row.stopId,
    minutesBefore: row.minutesBefore,
    tellIfLate: row.tellIfLate,
    firedAt: row.firedAt?.toISOString() ?? null,
  };
}

/** With the time the timetable brings each bus to its stop, and a label. */
async function repeatingAlerts(db: Db, where: ReturnType<typeof eq>): Promise<RepeatingAlert[]> {
  const ends = db
    .select({
      routeId: routeStops.routeId,
      first: sql<number>`min(${routeStops.distanceAlongM})`.as('first'),
      last: sql<number>`max(${routeStops.distanceAlongM})`.as('last'),
    })
    .from(routeStops)
    .groupBy(routeStops.routeId)
    .as('ends');
  const rows = await db
    .select({
      alert: stopAlerts,
      departTime: scheduledTrips.departTime,
      direction: scheduledTrips.direction,
      routeName: routes.nameEn,
      along: routeStops.distanceAlongM,
      first: ends.first,
      last: ends.last,
    })
    .from(stopAlerts)
    .innerJoin(scheduledTrips, eq(scheduledTrips.id, stopAlerts.scheduledTripId))
    .innerJoin(routes, eq(routes.id, scheduledTrips.routeId))
    .innerJoin(
      routeStops,
      and(eq(routeStops.routeId, routes.id), eq(routeStops.stopId, stopAlerts.stopId)),
    )
    .innerJoin(ends, eq(ends.routeId, routes.id))
    .where(and(where, isNotNull(stopAlerts.scheduledTripId)))
    .orderBy(scheduledTrips.departTime);
  return rows.map(({ alert, departTime, direction, routeName, along, first, last }) => ({
    kind: 'repeating',
    id: alert.id,
    scheduledTripId: alert.scheduledTripId!,
    stopId: alert.stopId,
    minutesBefore: alert.minutesBefore,
    tellIfLate: alert.tellIfLate,
    time: clockAt(departTime, Math.abs(along - (direction === 'outbound' ? first : last))),
    label: alert.label ?? routeName,
    daysOfWeek: alert.daysOfWeek ?? [],
    enabled: alert.enabled,
  }));
}
