import { schema, type Db } from '@devbus/db';
import { hourOfWeek } from '@devbus/shared';
import { inArray } from 'drizzle-orm';

import type { History } from './predict';

/** The nightly job changes them once a day, so reading them again now and then is enough. */
const FRESH_MS = 10 * 60_000;
/** Fewer runs than this say little. */
export const SEGMENT_SAMPLES = 3;

type Learned = { p50S: number; samples: number };
type Segment = { byHour: Map<number, Learned>; all?: number };
type Road = { at: number; segments: Map<string, Segment> };

const keyOf = (from: string, to: string) => `${from} ${to}`;

/** What segment_times knows about each route, for predict(). */
export function createHistory(db: Db) {
  const roads = new Map<string, Road>();

  return {
    /** The history of each route, read again when it is older than 10 minutes. */
    async load(routeIds: string[], now: number): Promise<(routeId: string) => History> {
      const stale = routeIds.filter((id) => !(now - (roads.get(id)?.at ?? -Infinity) < FRESH_MS));
      if (stale.length > 0) {
        const { segmentTimes } = schema;
        const rows = await db
          .select()
          .from(segmentTimes)
          .where(inArray(segmentTimes.routeId, stale));
        const byRoute = Map.groupBy(rows, ({ routeId }) => routeId);
        for (const id of stale) roads.set(id, { at: now, segments: learn(byRoute.get(id) ?? []) });
      }
      return (routeId) => historyOf(roads.get(routeId)?.segments);
    },
  };
}

export type HistoryLoader = ReturnType<typeof createHistory>;

function learn(rows: (typeof schema.segmentTimes.$inferSelect)[]) {
  const segments = new Map<string, Segment>();
  for (const { fromStop, toStop, hourOfWeek: hour, p50S, samples } of rows) {
    const key = keyOf(fromStop, toStop);
    const segment = segments.get(key) ?? { byHour: new Map() };
    segment.byHour.set(hour, { p50S, samples });
    segments.set(key, segment);
  }
  for (const segment of segments.values()) {
    const learned = [...segment.byHour.values()];
    const samples = learned.reduce((sum, { samples: n }) => sum + n, 0);
    // Every hour of the week together, for an hour that has seen too few buses.
    if (samples >= SEGMENT_SAMPLES) {
      segment.all = learned.reduce((sum, { p50S, samples: n }) => sum + p50S * n, 0) / samples;
    }
  }
  return segments;
}

const historyOf =
  (segments: Map<string, Segment> = new Map()): History =>
  (from, to, at) => {
    const segment = segments.get(keyOf(from, to));
    const hour = segment?.byHour.get(hourOfWeek(at));
    return hour && hour.samples >= SEGMENT_SAMPLES ? hour.p50S : segment?.all;
  };
