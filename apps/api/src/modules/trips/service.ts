import { schema, settleHelped, type Db } from '@devbus/db';
import type { JoinBody, JoinedTrip, OnBusAnswer, UserRole } from '@devbus/shared';
import { and, eq, inArray, isNull, ne, or } from 'drizzle-orm';

import { HttpError } from '../../errors';

import { serviceDateOf } from './serviceDate';

const { riderFlags, routes, scheduledTrips, tripRiders, trips, tripViews, users } = schema;

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** Starts sharing on a trip. Asking again changes nothing; another trip ends the one before. */
export function joinTrip(
  db: Db,
  user: { sub: string; role: UserRole },
  body: JoinBody,
): Promise<JoinedTrip> {
  if (body.mode === 'conductor' && user.role === 'rider') {
    throw new HttpError('forbidden', 'Only conductors can join as one');
  }
  return db.transaction(async (tx) => {
    // Locked, so two requests of one phone cannot both start a trip.
    const [known] = await tx
      .select({ id: users.id, trustScore: users.trustScore })
      .from(users)
      .where(eq(users.id, user.sub))
      .for('update');
    if (!known) throw new HttpError('unauthorized', 'This account no longer exists');

    const tripId = 'tripId' in body ? body.tripId : await runOf(tx, body.scheduledTripId);
    const running = and(
      eq(trips.id, tripId),
      // A bus that went silent may still be on the road. The next point puts it back on the map.
      or(inArray(trips.status, ['scheduled', 'live']), eq(trips.endReason, 'silence')),
    );
    if ((await tx.$count(trips, running)) === 0) {
      throw new HttpError('not_found', 'This trip has ended');
    }

    const sharing = and(eq(tripRiders.userId, user.sub), isNull(tripRiders.leftAt));
    await tx
      .update(tripRiders)
      .set({ leftAt: new Date() })
      .where(and(sharing, ne(tripRiders.tripId, tripId)));
    // The trip before ended here: count the people it helped.
    await settleHelped(tx, { userId: user.sub });
    if ((await tx.$count(tripRiders, sharing)) === 0) {
      const { mode } = body;
      await tx
        .insert(tripRiders)
        // The rider's trust so far: it rises with trips that agree with others, falls with flags.
        .values({ tripId, userId: user.sub, mode, trustScore: known.trustScore });
    }
    return { tripId };
  });
}

/** The trip that drives this departure now. The first one on the bus creates it. */
async function runOf(tx: Tx, scheduledTripId: string) {
  const [departure] = await tx
    .select({ departTime: scheduledTrips.departTime, daysOfWeek: scheduledTrips.daysOfWeek })
    .from(scheduledTrips)
    .innerJoin(routes, and(eq(routes.id, scheduledTrips.routeId), eq(routes.active, true)))
    .where(eq(scheduledTrips.id, scheduledTripId));
  const serviceDate = departure && serviceDateOf(departure, Date.now());
  if (!serviceDate) throw new HttpError('not_found', 'This bus does not run now');

  await tx.insert(trips).values({ scheduledTripId, serviceDate }).onConflictDoNothing();
  const [trip] = await tx
    .select({ id: trips.id })
    .from(trips)
    .where(and(eq(trips.scheduledTripId, scheduledTripId), eq(trips.serviceDate, serviceDate)));
  if (!trip) throw new Error('The trip was not saved');
  return trip.id;
}

/** Ends sharing, and counts the people it helped. Nothing happens for someone who has already left. */
export async function leaveTrip(db: Db, userId: string, tripId: string) {
  await db
    .update(tripRiders)
    .set({ leftAt: new Date() })
    .where(
      and(eq(tripRiders.userId, userId), eq(tripRiders.tripId, tripId), isNull(tripRiders.leftAt)),
    );
  await settleHelped(db, { tripId });
}

/**
 * The answer to "Are you on this bus?", asked when the location worker flagged the rider. Not on it:
 * they leave the trip, as their phone stops sharing.
 */
export async function answerOnBus(db: Db, userId: string, tripId: string, { onBus }: OnBusAnswer) {
  const asked = and(
    eq(riderFlags.tripId, tripId),
    eq(riderFlags.userId, userId),
    eq(riderFlags.reason, 'off_bus'),
  );
  const answered = await db
    .update(riderFlags)
    .set({ saidOnBus: onBus, answeredAt: new Date() })
    .where(asked)
    .returning({ id: riderFlags.id });
  if (answered.length === 0) throw new HttpError('not_found', 'Nobody asked you about this trip');
  if (!onBus) await leaveTrip(db, userId, tripId);
}

/**
 * Someone has this live bus open in the app: kept by the minute, to count the people its riders
 * helped. Only while the trip runs.
 */
export async function viewTrip(db: Db, userId: string, tripId: string, now: number) {
  const viewedAt = new Date(now - (now % 60_000));
  const [trip] = await db.select({ status: trips.status }).from(trips).where(eq(trips.id, tripId));
  if (!trip) throw new HttpError('not_found', 'No such trip');
  if (trip.status !== 'live') return;
  await db.insert(tripViews).values({ tripId, userId, viewedAt }).onConflictDoNothing();
}
