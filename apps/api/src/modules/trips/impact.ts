import { settleHelped, type Db } from '@devbus/db';
import {
  BADGES,
  DAY_MS,
  dateOf,
  FIFTY_TRIPS,
  HILL_CLIMBER_TRIPS,
  indiaTime,
  MONSOON_MONTHS,
  SHORTEST_TRIP_MS,
  type Badge,
  type Direction,
  type Impact,
} from '@devbus/shared';
import { sql } from 'drizzle-orm';

/** One trip the rider shared, as GET /me/impact counts it. */
export type SharedTrip = {
  tripId: string;
  routeId: string;
  direction: Direction;
  /** When the rider started and stopped sharing it. Milliseconds since 1970. */
  startedAt: number;
  endedAt: number;
  peopleHelped: number;
};

/** The sharedDates of the last two weeks: enough for this week and the one before. */
const RECENT_DAYS = 14;

/** Trips shared, people helped, streak and badges. */
export async function getImpact(db: Db, userId: string, now: number): Promise<Impact> {
  // Rides that ended without their trip ending: left early, another bus, a report.
  await settleHelped(db, { userId });
  const rows = await db.execute<{
    tripId: string;
    routeId: string;
    direction: Direction;
    startedAt: Date | string;
    endedAt: Date | string;
    peopleHelped: number;
  }>(sql`
    select
      r.trip_id as "tripId",
      s.route_id as "routeId",
      s.direction,
      min(r.joined_at) as "startedAt",
      max(r.left_at) as "endedAt",
      coalesce(sum(r.people_helped), 0)::int as "peopleHelped"
    from trip_riders r
    join trips t on t.id = r.trip_id
    join scheduled_trips s on s.id = t.scheduled_trip_id
    where r.user_id = ${userId}
      and r.left_at is not null
      and r.left_at - r.joined_at >= ${`${SHORTEST_TRIP_MS} milliseconds`}::interval
      and not exists (
        select from rider_flags f
        where f.trip_id = r.trip_id and f.user_id = r.user_id and f.reason = 'mock_location'
      )
    group by r.trip_id, s.route_id, s.direction
    order by max(r.left_at)`);
  const trips = rows.map(({ startedAt, endedAt, ...trip }) => ({
    ...trip,
    startedAt: new Date(startedAt).getTime(),
    endedAt: new Date(endedAt).getTime(),
  }));
  return impactOf(trips, now);
}

/** The same from the trips, oldest first. */
export function impactOf(trips: SharedTrip[], now: number): Impact {
  const days = new Set(trips.map(({ startedAt }) => dateOf(startedAt)));
  const last = trips.at(-1);
  const badges = badgesOf(trips);
  const before = badgesOf(trips.slice(0, -1));
  return {
    peopleHelped: trips.reduce((sum, { peopleHelped }) => sum + peopleHelped, 0),
    tripsShared: trips.length,
    streakDays: streakOf(days, now),
    sharedDates: [...days].filter((day) => day > dateOf(now - RECENT_DAYS * DAY_MS)).sort(),
    badges,
    lastTrip: last
      ? {
          tripId: last.tripId,
          routeId: last.routeId,
          direction: last.direction,
          peopleHelped: last.peopleHelped,
          newBadges: badges.filter((badge) => !before.includes(badge)),
        }
      : null,
  };
}

/** Days in a row with a shared trip, India time. A streak lives through today until it ends. */
function streakOf(days: Set<string>, now: number) {
  let day = days.has(dateOf(now)) ? now : now - DAY_MS;
  let streak = 0;
  while (days.has(dateOf(day))) {
    streak += 1;
    day -= DAY_MS;
  }
  return streak;
}

function badgesOf(trips: SharedTrip[]): Badge[] {
  const earned: Record<Badge, boolean> = {
    first_ride: trips.length >= 1,
    monsoon_rider: trips.some(({ startedAt }) =>
      MONSOON_MONTHS.includes(indiaTime(startedAt).getUTCMonth() + 1),
    ),
    hill_climber: trips.length >= HILL_CLIMBER_TRIPS,
    fifty_trips: trips.length >= FIFTY_TRIPS,
  };
  return BADGES.filter((badge) => earned[badge]);
}
