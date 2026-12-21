import { sql } from 'drizzle-orm';

import type { Db } from './index';

/** The database, or a transaction of it. */
type Runs = { execute: Db['execute'] };

/**
 * Counts the people each ended ride helped, once: other users who had its bus open in the app, or
 * had an alert for it, while the rider was sharing it. A ride from a mock-location app helped nobody.
 * For the rides of one trip, as it ends, or of one user, for those that ended another way.
 */
export async function settleHelped(db: Runs, of: { tripId: string } | { userId: string }) {
  const which =
    'tripId' in of ? sql`r.trip_id = ${of.tripId}::uuid` : sql`r.user_id = ${of.userId}::uuid`;
  await db.execute(sql`
    update trip_riders r
    set people_helped = case
      when exists (
        select from rider_flags f
        where f.trip_id = r.trip_id and f.user_id = r.user_id and f.reason = 'mock_location'
      ) then 0
      else (
        select count(*)::int from (
          select v.user_id from trip_views v
          where v.trip_id = r.trip_id
            and v.viewed_at >= date_trunc('minute', r.joined_at)
            and v.viewed_at <= r.left_at
          union
          select a.user_id from stop_alerts a
          where a.created_at <= r.left_at
            and (
              a.trip_id = r.trip_id
              or (
                a.scheduled_trip_id = t.scheduled_trip_id
                and a.enabled
                and extract(isodow from t.service_date)::int = any(a.days_of_week)
              )
            )
        ) as helped
        where helped.user_id <> r.user_id
      )
    end
    from trips t
    where t.id = r.trip_id and r.left_at is not null and r.people_helped is null and ${which}`);
}
