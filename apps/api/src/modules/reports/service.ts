import { schema, settleHelped, type Db } from '@devbus/db';
import {
  busKey,
  CANCELLED_BY,
  etaKey,
  liveKey,
  passedKey,
  ridersKey,
  routeRoom,
  stopRoom,
  TRUSTED,
  type ReportBody,
  type ReportResult,
} from '@devbus/shared';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';

import { HttpError } from '../../errors';
import type { Tell } from '../../realtime/tell';

const { reports, tripRiders, trips } = schema;

type Context = { db: Db; redis: Redis; tell: Tell };

type Trip = {
  id: string;
  status: 'scheduled' | 'live' | 'completed' | 'cancelled';
  over: boolean;
  routeId: string;
  scheduledTripId: string;
  serviceDate: string;
  stopIds: string[];
};

/**
 * Crowded, breakdown, cancelled or wrong bus. Crowded and breakdown go out to the phones that
 * follow the route or one of its stops. Enough trusted riders saying it is cancelled cancel the
 * trip; "wrong bus" takes the rider off it.
 */
export async function createReport(
  { db, redis, tell }: Context,
  userId: string,
  body: ReportBody,
): Promise<ReportResult> {
  const { trip, cancelledNow } = await db.transaction(async (tx) => {
    // Locked, so two reports of the same trip are counted one after the other.
    const [trip] = await tx.execute<Trip>(sql`
      select
        t.id,
        t.status,
        t.status = 'cancelled' or (t.status = 'completed' and t.end_reason is distinct from 'silence')
          as "over",
        s.route_id as "routeId",
        t.scheduled_trip_id as "scheduledTripId",
        t.service_date::text as "serviceDate",
        array(
          select stop_id::text from route_stops where route_id = s.route_id order by distance_along_m
        ) as "stopIds"
      from trips t
      join scheduled_trips s on s.id = t.scheduled_trip_id
      where t.id = ${body.tripId}
      for update of t`);
    if (!trip) throw new HttpError('not_found', 'No such trip');
    // Saying again what is already known changes nothing.
    if (trip.status === 'cancelled' && body.type === 'cancelled') {
      return { trip, cancelledNow: false };
    }
    if (trip.over) throw new HttpError('not_found', 'This trip has ended');

    await tx.insert(reports).values({
      tripId: trip.id,
      userId,
      type: body.type,
      fullness: body.type === 'crowded' ? body.fullness : null,
    });

    if (body.type === 'wrong_bus') {
      await tx
        .update(tripRiders)
        .set({ leftAt: new Date() })
        .where(
          and(
            eq(tripRiders.tripId, trip.id),
            eq(tripRiders.userId, userId),
            isNull(tripRiders.leftAt),
          ),
        );
      await settleHelped(tx, { userId });
    }
    if (body.type !== 'cancelled') return { trip, cancelledNow: false };

    const [{ sayCancelled = 0 } = {}] = await tx.execute<{ sayCancelled: number }>(sql`
      select count(distinct r.user_id)::int as "sayCancelled"
      from reports r
      join users u on u.id = r.user_id
      where r.trip_id = ${trip.id}
        and r.type = 'cancelled'
        and (
          u.role in ('conductor', 'admin')
          or coalesce((
            select trust_score from trip_riders
            where user_id = r.user_id
            order by joined_at desc
            limit 1
          ), 0) >= ${TRUSTED}
        )`);
    if (sayCancelled < CANCELLED_BY) return { trip, cancelledNow: false };

    const endedAt = new Date();
    await tx
      .update(trips)
      .set({ status: 'cancelled', endedAt, endReason: null })
      .where(eq(trips.id, trip.id));
    await tx
      .update(tripRiders)
      .set({ leftAt: endedAt })
      .where(and(eq(tripRiders.tripId, trip.id), isNull(tripRiders.leftAt)));
    await settleHelped(tx, { tripId: trip.id });
    return { trip, cancelledNow: true };
  });

  const rooms = [routeRoom(trip.routeId), ...trip.stopIds.map(stopRoom)];
  if (cancelledNow) {
    // Off the map now: no point of it is taken any more, so the location worker would never know.
    await redis
      .multi()
      .del(busKey(trip.id), etaKey(trip.id), passedKey(trip.id), ridersKey(trip.id))
      .zrem(liveKey(trip.routeId), trip.id)
      .exec();
    tell(rooms, 'trip.status', { tripId: trip.id, routeId: trip.routeId, status: 'cancelled' });
  } else if (body.type === 'crowded' || body.type === 'breakdown') {
    const fullness = body.type === 'crowded' ? body.fullness : null;
    tell(rooms, 'trip.report', { tripId: trip.id, type: body.type, fullness });
  }

  return {
    waitingAhead: await countWaitingAhead(db, redis, trip, userId),
    cancelled: cancelledNow || trip.status === 'cancelled',
  };
}

/**
 * The other people with an alert for this bus, at a stop it has not passed: those a report reaches.
 * Before the bus is on the map, every stop of the trip.
 */
async function countWaitingAhead(db: Db, redis: Redis, trip: Trip, userId: string) {
  const ahead = Object.keys(await redis.hgetall(etaKey(trip.id)));
  const stopIds = ahead.length > 0 ? ahead : trip.stopIds;
  const [{ waiting = 0 } = {}] = await db.execute<{ waiting: number }>(sql`
    select count(distinct user_id)::int as "waiting"
    from stop_alerts
    where user_id <> ${userId}
      and stop_id in (select jsonb_array_elements_text(${JSON.stringify(stopIds)}::jsonb)::uuid)
      and (
        trip_id = ${trip.id}
        or (
          scheduled_trip_id = ${trip.scheduledTripId}
          and enabled
          and extract(isodow from ${trip.serviceDate}::date)::int = any(days_of_week)
        )
      )`);
  return waiting;
}
