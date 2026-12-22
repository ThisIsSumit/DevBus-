import { reportBody, type ReportBody } from '@devbus/shared';

import { isNetworkError } from '../../lib/connectivity';
import type { Sql } from '../../lib/sql';

/** A report says how the bus is now: one that waited longer says nothing about it any more. */
export const KEPT_MS = 20 * 60_000;

const TABLES = `
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    made_at INTEGER NOT NULL,
    report TEXT NOT NULL
  );
`;

/** Reports made without a network. In a file, so a closed app loses none. */
export function createReportQueue(db: Sql) {
  db.execSync(TABLES);
  return {
    add(report: ReportBody, now: number) {
      db.runSync('INSERT INTO reports (made_at, report) VALUES (?, ?)', [
        now,
        JSON.stringify(report),
      ]);
    },

    /** Oldest first. Those too old to matter are dropped on the way. */
    waiting(now: number): { id: number; report: ReportBody }[] {
      db.runSync('DELETE FROM reports WHERE made_at <= ?', [now - KEPT_MS]);
      const rows = db.getAllSync<{ id: number; report: string }>(
        'SELECT id, report FROM reports ORDER BY id',
        [],
      );
      return rows.flatMap(({ id, report }) => {
        const { data } = reportBody.safeParse(JSON.parse(report));
        if (data) return [{ id, report: data }];
        db.runSync('DELETE FROM reports WHERE id = ?', [id]);
        return [];
      });
    },

    remove(id: number) {
      db.runSync('DELETE FROM reports WHERE id = ?', [id]);
    },

    /** When the account goes: what waits here is the rider's. */
    clear() {
      db.runSync('DELETE FROM reports', []);
    },
  };
}

export type ReportQueue = ReturnType<typeof createReportQueue>;

/**
 * Sends what waits, oldest first, one at a time. Without a network it stops and keeps the rest; a
 * report the server turns down is dropped, as sending it again would not change its mind. Answers
 * with how many went out.
 */
export function createReportSender(
  queue: ReportQueue,
  send: (report: ReportBody) => Promise<unknown>,
  now: () => number = Date.now,
) {
  let running: Promise<number> | undefined;

  async function sendAll() {
    let sent = 0;
    for (const { id, report } of queue.waiting(now())) {
      try {
        await send(report);
        sent += 1;
      } catch (error) {
        if (isNetworkError(error)) break;
        console.warn('A waiting report was turned down', error);
      }
      queue.remove(id);
    }
    return sent;
  }

  return {
    flush(): Promise<number> {
      running ??= sendAll().finally(() => {
        running = undefined;
      });
      return running;
    },
  };
}
