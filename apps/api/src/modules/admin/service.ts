import type { Db } from '@devbus/db';
import type { AdminFlags } from '@devbus/shared';
import { sql } from 'drizzle-orm';

/** As many of each as the page shows: the newest flags first. */
const LISTED = 100;

type Dated<Row> = Omit<Row, 'lastFlagAt'> & { lastFlagAt: Date | string };
const iso = <Row>({ lastFlagAt, ...row }: Dated<Row>) => ({
  ...row,
  lastFlagAt: new Date(lastFlagAt).toISOString(),
});

/** The trips with flagged riders, and the flagged riders, for the admin page. */
export async function listFlags(db: Db): Promise<AdminFlags> {
  const [trips, users] = await Promise.all([
    db.execute<Dated<AdminFlags['trips'][number]>>(sql`
      select
        t.id as "tripId",
        r.code as "routeCode",
        s.direction,
        t.service_date::text as "serviceDate",
        to_char(s.depart_time, 'HH24:MI') as "departTime",
        t.status::text as "status",
        count(distinct f.user_id)::int as "flaggedRiders",
        count(*) filter (where f.reason = 'mock_location')::int as "mockLocation",
        count(*) filter (where f.reason = 'off_bus')::int as "offBus",
        max(f.created_at) as "lastFlagAt"
      from rider_flags f
      join trips t on t.id = f.trip_id
      join scheduled_trips s on s.id = t.scheduled_trip_id
      join routes r on r.id = s.route_id
      group by t.id, r.code, s.direction, s.depart_time
      order by max(f.created_at) desc
      limit ${LISTED}`),
    db.execute<Dated<AdminFlags['users'][number]>>(sql`
      select
        u.id as "userId",
        u.name,
        u.role,
        u.trust_score as "trustScore",
        count(*) filter (where f.reason = 'mock_location')::int as "mockLocation",
        count(*) filter (where f.reason = 'off_bus')::int as "offBus",
        count(*) filter (where f.said_on_bus)::int as "saidOnBus",
        count(*) filter (where not f.said_on_bus)::int as "saidNotOnBus",
        max(f.created_at) as "lastFlagAt"
      from rider_flags f
      join users u on u.id = f.user_id
      group by u.id
      order by max(f.created_at) desc
      limit ${LISTED}`),
  ]);
  return { trips: trips.map(iso), users: users.map(iso) };
}
