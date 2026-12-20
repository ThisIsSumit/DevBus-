import type { LocationPoint } from '@devbus/shared';

type Value = string | number;

/** The part of an expo-sqlite database that the queue uses. The tests bring their own. */
export type Sql = {
  execSync(source: string): void;
  runSync(source: string, params: Value[]): unknown;
  getAllSync<Row>(source: string, params: Value[]): Row[];
};

const KEPT_MS = 24 * 60 * 60_000;

const TABLES = `
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS points (
    trip_id TEXT NOT NULL,
    recorded_at INTEGER NOT NULL,
    point TEXT NOT NULL,
    PRIMARY KEY (trip_id, recorded_at)
  ) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS leaves (trip_id TEXT PRIMARY KEY) WITHOUT ROWID;
`;

/** What the server has not heard yet. It is in a file, so a closed app or a tunnel loses nothing. */
export function createQueue(db: Sql) {
  db.execSync(TABLES);

  return {
    add(tripId: string, point: LocationPoint) {
      const at = Date.parse(point.recordedAt);
      db.runSync('INSERT OR IGNORE INTO points VALUES (?, ?, ?)', [
        tripId,
        at,
        JSON.stringify(point),
      ]);
    },

    /** The oldest points of one trip. An upload is always about a single trip. */
    next(limit: number): { tripId: string; points: LocationPoint[] } | undefined {
      const [first] = db.getAllSync<{ trip_id: string }>(
        'SELECT trip_id FROM points ORDER BY recorded_at LIMIT 1',
        [],
      );
      if (!first) return undefined;
      const rows = db.getAllSync<{ point: string }>(
        'SELECT point FROM points WHERE trip_id = ? ORDER BY recorded_at LIMIT ?',
        [first.trip_id, limit],
      );
      return {
        tripId: first.trip_id,
        points: rows.map(({ point }) => JSON.parse(point) as LocationPoint),
      };
    },

    remove(tripId: string, points: LocationPoint[]) {
      const times = points.map(({ recordedAt }) => Date.parse(recordedAt));
      const marks = times.map(() => '?').join(', ');
      db.runSync(`DELETE FROM points WHERE trip_id = ? AND recorded_at IN (${marks})`, [
        tripId,
        ...times,
      ]);
    },

    count() {
      const [row] = db.getAllSync<{ n: number }>('SELECT count(*) AS n FROM points', []);
      return row?.n ?? 0;
    },

    /** The server takes no points older than a day. */
    dropOld(now: number) {
      db.runSync('DELETE FROM points WHERE recorded_at <= ?', [now - KEPT_MS]);
    },

    /** Trips that ended on the phone. The server is told after their last point. */
    addLeave(tripId: string) {
      db.runSync('INSERT OR IGNORE INTO leaves VALUES (?)', [tripId]);
    },
    removeLeave(tripId: string) {
      db.runSync('DELETE FROM leaves WHERE trip_id = ?', [tripId]);
    },
    leaves() {
      return db
        .getAllSync<{ trip_id: string }>('SELECT trip_id FROM leaves', [])
        .map(({ trip_id }) => trip_id);
    },
  };
}
export type Queue = ReturnType<typeof createQueue>;
