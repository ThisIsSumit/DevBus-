import { schema, type Db } from '@devbus/db';
import type { JoinBody, JoinedTrip, RiderMode, UserRole } from '@devbus/shared';
import { and, eq, inArray, isNull, ne, or } from 'drizzle-orm';

import { HttpError, notBuilt } from '../../errors';

import { serviceDateOf } from './serviceDate';

const { routes, scheduledTrips, tripRiders, trips, users } = schema;

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** Before anyone has compared them with others on the same bus. Conductors start higher. */
const FIRST_TRUST: Record<RiderMode, number> = { rider: 0.5, conductor: 0.8 };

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
      .select({ id: users.id })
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
    if ((await tx.$count(tripRiders, sharing)) === 0) {
      const { mode } = body;
      await tx
        .insert(tripRiders)
        .values({ tripId, userId: user.sub, mode, trustScore: FIRST_TRUST[mode] });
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

/** Ends sharing. Nothing happens for someone who has already left. */
export async function leaveTrip(db: Db, userId: string, tripId: string) {
  await db
    .update(tripRiders)
    .set({ leftAt: new Date() })
    .where(
      and(eq(tripRiders.userId, userId), eq(tripRiders.tripId, tripId), isNull(tripRiders.leftAt)),
    );
}

/** Trips shared, people helped, streak. */
export async function getImpact(_userId: string) {
  return notBuilt();
}
