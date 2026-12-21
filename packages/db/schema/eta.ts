import { ETA_CONFIDENCES } from '@devbus/shared';
import {
  bigint,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  uuid,
} from 'drizzle-orm/pg-core';

import { time } from './columns';
import { routes, scheduledTrips, stops } from './routes';
import { trips } from './trips';

export const etaConfidenceEnum = pgEnum('eta_confidence', ETA_CONFIDENCES);

/**
 * When a bus went by a stop. Teaches segment_times and the usual delays each night. A trip leads
 * to its riders, so these go after 30 days, like the raw points.
 */
export const stopPasses = pgTable(
  'stop_passes',
  {
    tripId: uuid('trip_id')
      .notNull()
      .references(() => trips.id, { onDelete: 'cascade' }),
    stopId: uuid('stop_id')
      .notNull()
      .references(() => stops.id),
    scheduledTripId: uuid('scheduled_trip_id')
      .notNull()
      .references(() => scheduledTrips.id, { onDelete: 'cascade' }),
    routeId: uuid('route_id')
      .notNull()
      .references(() => routes.id, { onDelete: 'cascade' }),
    passedAt: time('passed_at').notNull(),
    /** When the timetable had it there. */
    timetableAt: time('timetable_at').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.tripId, table.stopId] }),
    index('stop_passes_passed_idx').on(table.passedAt),
  ],
);

/** ETAs of a live bus, one a minute for each stop ahead, until it goes by and they are scored. */
export const etaPredictions = pgTable(
  'eta_predictions',
  {
    tripId: uuid('trip_id')
      .notNull()
      .references(() => trips.id, { onDelete: 'cascade' }),
    stopId: uuid('stop_id')
      .notNull()
      .references(() => stops.id),
    madeAt: time('made_at').notNull(),
    predictedAt: time('predicted_at').notNull(),
    confidence: etaConfidenceEnum('confidence').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.tripId, table.stopId, table.madeAt] }),
    index('eta_predictions_made_idx').on(table.madeAt),
  ],
);

/** How far off each ETA was. Without trip or rider, so it is anonymous and kept. */
export const etaAccuracy = pgTable(
  'eta_accuracy',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    routeId: uuid('route_id')
      .notNull()
      .references(() => routes.id, { onDelete: 'cascade' }),
    stopId: uuid('stop_id')
      .notNull()
      .references(() => stops.id),
    /** scheduled: the timetable with the usual delay, as shown when nobody shares the bus. */
    confidence: etaConfidenceEnum('confidence').notNull(),
    madeAt: time('made_at').notNull(),
    /** How long before the bus came the ETA was made. */
    horizonS: integer('horizon_s').notNull(),
    /** When it came minus when it was expected: above 0 when it was later. */
    errorS: integer('error_s').notNull(),
    /** India time, as in segment_times. */
    hourOfWeek: smallint('hour_of_week').notNull(),
  },
  (table) => [index('eta_accuracy_route_idx').on(table.routeId, table.madeAt)],
);
