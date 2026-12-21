import type { Db } from '@devbus/db';
import { DAY_MS } from '@devbus/shared';
import { sql } from 'drizzle-orm';

import type { Worker } from '../worker';

const KEPT_DAYS = 30;
/** More often than daily, so a restart at the wrong moment never skips a day. */
const EVERY_MS = 6 * 60 * 60_000;

/**
 * Deletes raw location points and stop passes after 30 days, and makes the table's parts for the days
 * ahead. ETAs kept for scoring go after a day: their bus never reached those stops.
 */
export const cleanupWorker: Worker = {
  name: 'cleanup',
  built: true,
  async start({ db, log }) {
    const clean = async () => {
      try {
        const dropped = await cleanPoints(db, Date.now());
        if (dropped.length > 0) log.info({ dropped }, 'deleted old points');
      } catch (error) {
        log.error(error, 'Could not delete old points');
      }
    };
    await clean();
    const timer = setInterval(() => void clean(), EVERY_MS);
    return () => clearInterval(timer);
  },
};

/** location_points has one partition for each day (UTC). Dropping one is quicker than deleting rows. */
export function cleanPoints(db: Db, now: number) {
  const today = new Date(now).toISOString().slice(0, 10);
  return db.transaction(async (tx) => {
    // Not a notice for every partition that is there already.
    await tx.execute(sql`set local client_min_messages = error`);
    // From yesterday, as phones send late points too.
    await tx.execute(sql`select create_location_partitions(${today}::date - 1, 9)`);

    const old = await tx.execute<{ name: string }>(sql`
      select c.relname as name
      from pg_inherits i
      join pg_class c on c.oid = i.inhrelid
      where i.inhparent = 'location_points'::regclass
        and c.relname ~ '^location_points_[0-9]{8}$'
        and to_date(right(c.relname, 8), 'YYYYMMDD') <= ${today}::date - ${KEPT_DAYS}::int
      order by c.relname`);
    for (const { name } of old) await tx.execute(sql`drop table ${sql.identifier(name)}`);

    // Points of a day that had no partition yet.
    const oldest = new Date(now - KEPT_DAYS * 24 * 60 * 60_000).toISOString();
    await tx.execute(sql`delete from location_points_default where recorded_at < ${oldest}`);
    await tx.execute(sql`delete from stop_passes where passed_at < ${oldest}`);
    const yesterday = new Date(now - DAY_MS).toISOString();
    await tx.execute(sql`delete from eta_predictions where made_at < ${yesterday}`);
    // Who watched which bus: counted into people_helped when each ride ended, which is long past.
    await tx.execute(sql`delete from trip_views where viewed_at < ${yesterday}`);
    return old.map(({ name }) => name);
  });
}
