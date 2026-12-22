import {
  route as routeSchema,
  routeStop,
  timetableDeparture,
  type Route,
  type TimetableDeparture,
} from '@devbus/shared';
import { z } from 'zod';

import { inTransaction, type Sql } from '../../lib/sql';

const TABLES = `
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS routes (
    id TEXT PRIMARY KEY,
    seq INTEGER NOT NULL,
    route TEXT NOT NULL
  ) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS stops (
    route_id TEXT NOT NULL,
    seq INTEGER NOT NULL,
    stop_id TEXT NOT NULL,
    stop TEXT NOT NULL,
    PRIMARY KEY (route_id, seq)
  ) WITHOUT ROWID;
  CREATE INDEX IF NOT EXISTS stops_by_stop ON stops (stop_id);
  CREATE TABLE IF NOT EXISTS departures (
    id TEXT PRIMARY KEY,
    route_id TEXT NOT NULL,
    departure TEXT NOT NULL
  ) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS saved (what TEXT PRIMARY KEY, at INTEGER NOT NULL) WITHOUT ROWID;
`;

type What = 'routes' | 'timetable';

/** A route without its stops: those have a table of their own. */
const routeRow = routeSchema.omit({ stops: true });

/** Reads a row that an older app may have written differently. Such a row is left out. */
function readRow<Schema extends z.ZodType>(schema: Schema, json: string) {
  try {
    return schema.safeParse(JSON.parse(json)).data as z.infer<Schema> | undefined;
  } catch {
    return undefined;
  }
}

/**
 * Routes, their stops and the timetable, as the server last gave them: with them the app shows the
 * timetable's buses without a network. Each save replaces everything of its kind, so a route or a
 * departure that was dropped goes too.
 */
export function createTransitStore(db: Sql) {
  db.execSync(TABLES);
  const markSaved = (what: What, at: number) =>
    db.runSync('INSERT OR REPLACE INTO saved VALUES (?, ?)', [what, at]);

  return {
    saveRoutes(routes: Route[], now: number) {
      inTransaction(db, () => {
        db.runSync('DELETE FROM routes', []);
        db.runSync('DELETE FROM stops', []);
        routes.forEach(({ stops, ...route }, seq) => {
          db.runSync('INSERT INTO routes VALUES (?, ?, ?)', [route.id, seq, JSON.stringify(route)]);
          stops.forEach((stop, stopSeq) =>
            db.runSync('INSERT INTO stops VALUES (?, ?, ?, ?)', [
              route.id,
              stopSeq,
              stop.id,
              JSON.stringify(stop),
            ]),
          );
        });
        markSaved('routes', now);
      });
    },

    /** In the order the server gave them. */
    routes(): Route[] {
      const rows = db.getAllSync<{ route: string }>('SELECT route FROM routes ORDER BY seq', []);
      const stops = db.getAllSync<{ route_id: string; stop: string }>(
        'SELECT route_id, stop FROM stops ORDER BY route_id, seq',
        [],
      );
      const byRoute = Map.groupBy(stops, ({ route_id }) => route_id);
      return rows.flatMap(({ route: json }) => {
        const route = readRow(routeRow, json);
        if (!route) return [];
        const read = (byRoute.get(route.id) ?? []).map(({ stop }) => readRow(routeStop, stop));
        const routeStops = read.flatMap((stop) => (stop ? [stop] : []));
        // A route with a stop missing would put the buses in the wrong places.
        return routeStops.length === read.length && routeStops.length >= 2
          ? [{ ...route, stops: routeStops }]
          : [];
      });
    },

    saveTimetable(departures: TimetableDeparture[], now: number) {
      inTransaction(db, () => {
        db.runSync('DELETE FROM departures', []);
        for (const departure of departures) {
          db.runSync('INSERT INTO departures VALUES (?, ?, ?)', [
            departure.id,
            departure.routeId,
            JSON.stringify(departure),
          ]);
        }
        markSaved('timetable', now);
      });
    },

    /** Of the routes through that stop. */
    departuresAt(stopId: string): TimetableDeparture[] {
      const rows = db.getAllSync<{ departure: string }>(
        `SELECT departure FROM departures
         WHERE route_id IN (SELECT route_id FROM stops WHERE stop_id = ?)`,
        [stopId],
      );
      return rows.flatMap(({ departure }) => {
        const read = readRow(timetableDeparture, departure);
        return read ? [read] : [];
      });
    },

    /** When it was last saved, in milliseconds since 1970. */
    savedAt(what: What): number | undefined {
      const [row] = db.getAllSync<{ at: number }>('SELECT at FROM saved WHERE what = ?', [what]);
      return row?.at;
    },
  };
}

export type TransitStore = ReturnType<typeof createTransitStore>;
