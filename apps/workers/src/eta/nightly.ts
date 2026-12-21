import type { Db } from '@devbus/db';
import { sql } from 'drizzle-orm';

/** What the nightly job learns from. Passes are kept a little longer, then deleted. */
export const LEARN_DAYS = 28;

/**
 * Learns from the last 4 weeks of passes: how long each stretch between two stops takes at each
 * hour of the week (segment_times), and how late each departure usually is. An hour without new
 * runs keeps what was learned before.
 */
export async function learn(db: Db, now: number) {
  const since = new Date(now - LEARN_DAYS * 24 * 60 * 60_000).toISOString();
  return db.transaction(async (tx) => {
    const segments = await tx.execute(sql`
      with legs as (
        select
          p.route_id,
          lag(p.stop_id) over run as from_stop,
          p.stop_id as to_stop,
          lag(rs.seq) over run as from_seq,
          rs.seq as to_seq,
          lag(p.passed_at) over run as from_at,
          p.passed_at as to_at
        from stop_passes p
        join route_stops rs on rs.route_id = p.route_id and rs.stop_id = p.stop_id
        where p.passed_at >= ${since}
        window run as (partition by p.trip_id order by p.passed_at)
      ),
      timed as (
        select
          route_id,
          from_stop,
          to_stop,
          -- India time, as hourOfWeek() in packages/shared.
          ((extract(isodow from from_at at time zone 'Asia/Kolkata') - 1) * 24
            + extract(hour from from_at at time zone 'Asia/Kolkata'))::smallint as hour_of_week,
          extract(epoch from to_at - from_at) as seconds
        from legs
        -- Neighbours only: a stop missing between them would make one stretch out of two.
        where from_stop is not null and abs(to_seq - from_seq) = 1 and to_at > from_at
      )
      insert into segment_times (route_id, from_stop, to_stop, hour_of_week, p50_s, p90_s, samples)
      select
        route_id,
        from_stop,
        to_stop,
        hour_of_week,
        round(percentile_cont(0.5) within group (order by seconds)),
        round(percentile_cont(0.9) within group (order by seconds)),
        count(*)
      from timed
      group by route_id, from_stop, to_stop, hour_of_week
      on conflict (route_id, from_stop, to_stop, hour_of_week) do update
        set p50_s = excluded.p50_s, p90_s = excluded.p90_s, samples = excluded.samples
      returning 1`);

    const delays = await tx.execute(sql`
      with runs as (
        -- One delay for each run, so a run with many stops counts once.
        select
          scheduled_trip_id,
          percentile_cont(0.5) within group (order by extract(epoch from passed_at - timetable_at))
            as delay
        from stop_passes
        where passed_at >= ${since}
        group by trip_id, scheduled_trip_id
      ),
      usual as (
        select
          scheduled_trip_id,
          round(percentile_cont(0.5) within group (order by delay))::int as delay,
          count(*)::int as runs
        from runs
        group by scheduled_trip_id
      )
      update scheduled_trips s
      set typical_delay_s = u.delay, delay_samples = coalesce(u.runs, 0)
      from scheduled_trips every
      left join usual u on u.scheduled_trip_id = every.id
      where s.id = every.id
        and (s.typical_delay_s is distinct from u.delay or s.delay_samples <> coalesce(u.runs, 0))
      returning 1`);

    return { segments: segments.length, departures: delays.length };
  });
}
