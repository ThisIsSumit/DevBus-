import { createHmac, randomInt } from 'node:crypto';

import { schema, type Db } from '@devbus/db';
import {
  CONDUCTOR_TRUST,
  DAY_MS,
  dateOf,
  PIN_LENGTH,
  startOfDay,
  timetableAt,
  weekday,
  type ConductorPin,
  type ConductorVerifyBody,
  type DutyDay,
  type DutyTrip,
  type UserRole,
  type conductorPinBody,
} from '@devbus/shared';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import type { z } from 'zod';

import { HttpError } from '../../errors';

const { conductorPins, conductors, routes, users } = schema;

/** Tries one account may make in this time, right or wrong. Four digits are few. */
const MAX_TRIES = 5;
const TRIES_S = 15 * 60;
/** A bus counts as done this long after the timetable brings it to its last stop. */
const DONE_AFTER_MS = 30 * 60_000;

const hashPin = (pin: string, salt: string) =>
  createHmac('sha256', salt).update(`conductor pin ${pin}`).digest('hex');

const active = (now: Date) =>
  and(isNull(conductorPins.revokedAt), gt(conductorPins.expiresAt, now));

/** A new PIN for a depot, picked by the server, and different from every PIN still in use. */
export async function createPin(
  db: Db,
  salt: string,
  adminId: string,
  { depot, validDays }: z.infer<typeof conductorPinBody>,
): Promise<ConductorPin> {
  const now = new Date();
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const pin = String(randomInt(10 ** PIN_LENGTH)).padStart(PIN_LENGTH, '0');
    const pinHash = hashPin(pin, salt);
    if (
      (await db.$count(conductorPins, and(eq(conductorPins.pinHash, pinHash), active(now)))) > 0
    ) {
      continue;
    }
    const [row] = await db
      .insert(conductorPins)
      .values({
        pinHash,
        depot,
        createdBy: adminId,
        expiresAt: new Date(now.getTime() + validDays * DAY_MS),
      })
      .returning();
    return { id: row!.id, pin, depot: row!.depot, expiresAt: row!.expiresAt.toISOString() };
  }
  throw new HttpError('unavailable', 'Could not find a free PIN. Try again');
}

/**
 * Makes a rider a conductor of their usual route, with a PIN of any depot. Answers with the role
 * that goes into the next access token.
 */
export async function verifyConductor(
  db: Db,
  redis: Redis,
  salt: string,
  userId: string,
  { pin, routeId }: ConductorVerifyBody,
): Promise<UserRole> {
  const triesKey = `conductor-tries:${userId}`;
  const [[, tries] = []] =
    (await redis.multi().incr(triesKey).expire(triesKey, TRIES_S, 'NX').exec()) ?? [];
  if (Number(tries) > MAX_TRIES) {
    throw new HttpError('rate_limited', 'Too many wrong PINs. Try again in 15 minutes');
  }

  const now = new Date();
  const [found] = await db
    .select({ id: conductorPins.id })
    .from(conductorPins)
    .where(and(eq(conductorPins.pinHash, hashPin(pin, salt)), active(now)))
    .orderBy(sql`${conductorPins.createdAt} desc`)
    .limit(1);
  if (!found) throw new HttpError('wrong_code', 'That PIN is not right');
  const route = and(eq(routes.id, routeId), eq(routes.active, true));
  if ((await db.$count(routes, route)) === 0) {
    throw new HttpError('not_found', 'There is no such route');
  }

  const role = await db.transaction(async (tx) => {
    await tx
      .insert(conductors)
      .values({ userId, routeId, pinId: found.id })
      .onConflictDoUpdate({
        target: conductors.userId,
        set: { routeId, pinId: found.id, verifiedAt: now },
      });
    // An admin stays one. A new conductor starts with more trust; one who lost it does not get it
    // back by verifying again.
    await tx
      .update(users)
      .set({
        role: 'conductor',
        trustScore: sql`greatest(${users.trustScore}, ${CONDUCTOR_TRUST})`,
      })
      .where(and(eq(users.id, userId), eq(users.role, 'rider')));
    const [user] = await tx.select({ role: users.role }).from(users).where(eq(users.id, userId));
    if (!user) throw new HttpError('unauthorized', 'This account no longer exists');
    return user.role;
  });
  await redis.del(triesKey);
  return role;
}

/**
 * Today's departures of the conductor's route, both ways, in the order they leave. A run is done
 * once it has ended or should long have arrived, live while somebody shares it, and next otherwise.
 */
export async function conductorToday(db: Db, userId: string, now: number): Promise<DutyDay> {
  const [conductor] = await db
    .select({ routeId: conductors.routeId })
    .from(conductors)
    .where(eq(conductors.userId, userId));
  if (!conductor) throw new HttpError('forbidden', 'Verify as a conductor first');

  const today = dateOf(now);
  const rows = await db.execute<{
    scheduledTripId: string;
    direction: DutyTrip['direction'];
    departTime: string;
    lengthM: number;
    status: string | null;
  }>(sql`
    select
      st.id as "scheduledTripId",
      st.direction,
      st.depart_time::text as "departTime",
      (ends.last - ends.first)::float8 as "lengthM",
      t.status
    from scheduled_trips st
    cross join lateral (
      select min(distance_along_m) as first, max(distance_along_m) as last
      from route_stops where route_id = st.route_id
    ) as ends
    left join trips t on t.scheduled_trip_id = st.id and t.service_date = ${today}::date
    where st.route_id = ${conductor.routeId}
      and ${weekday(now)}::smallint = any(st.days_of_week)
    order by st.depart_time, st.direction`);

  const day = startOfDay(now);
  const trips = rows.map(({ scheduledTripId, direction, departTime, lengthM, status }) => {
    const arrives = timetableAt(day, departTime, lengthM);
    const state: DutyTrip['status'] =
      status === 'live'
        ? 'live'
        : status === 'completed' || status === 'cancelled' || now > arrives + DONE_AFTER_MS
          ? 'done'
          : 'next';
    return { scheduledTripId, direction, departTime: departTime.slice(0, 5), status: state };
  });

  // People who set an alert for a bus this conductor shared today: they watched it come.
  const [people] = await db.execute<{ n: number }>(sql`
    select count(distinct a.user_id)::int as n
    from trip_riders r
    join trips t on t.id = r.trip_id and t.service_date = ${today}::date
    join stop_alerts a on a.trip_id = t.id or (
      a.scheduled_trip_id = t.scheduled_trip_id
      and extract(isodow from t.service_date)::smallint = any(a.days_of_week)
    )
    where r.user_id = ${userId} and a.user_id <> ${userId}`);
  return { peopleToday: people?.n ?? 0, trips };
}
