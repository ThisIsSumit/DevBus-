import { REPORT_TYPES, RIDER_MODES, TRIP_END_REASONS, TRIP_STATUSES } from '@devbus/shared';
import { sql } from 'drizzle-orm';
import {
  check,
  date,
  index,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  smallint,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { point, time } from './columns';
import { scheduledTrips, stops } from './routes';
import { users } from './users';

export const tripStatusEnum = pgEnum('trip_status', TRIP_STATUSES);
export const tripEndReasonEnum = pgEnum('trip_end_reason', TRIP_END_REASONS);
export const riderModeEnum = pgEnum('rider_mode', RIDER_MODES);
export const reportTypeEnum = pgEnum('report_type', REPORT_TYPES);

/** One row per actual run of a bus. */
export const trips = pgTable(
  'trips',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    scheduledTripId: uuid('scheduled_trip_id')
      .notNull()
      .references(() => scheduledTrips.id),
    serviceDate: date('service_date').notNull(),
    status: tripStatusEnum('status').notNull().default('scheduled'),
    startedAt: time('started_at'),
    endedAt: time('ended_at'),
    endReason: tripEndReasonEnum('end_reason'),
  },
  (table) => [uniqueIndex('trips_run_idx').on(table.scheduledTripId, table.serviceDate)],
);

export const tripRiders = pgTable(
  'trip_riders',
  {
    tripId: uuid('trip_id')
      .notNull()
      .references(() => trips.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    mode: riderModeEnum('mode').notNull(),
    joinedAt: time('joined_at').notNull().defaultNow(),
    leftAt: time('left_at'),
    trustScore: real('trust_score').notNull(),
  },
  (table) => [primaryKey({ columns: [table.tripId, table.userId, table.joinedAt] })],
);

/**
 * Partitioned by day and deleted after 30 days. Drizzle cannot express partitions, so
 * the first migration has PARTITION BY and create_location_partitions() added by hand. The cleanup
 * worker calls that function, and drops the partitions that are too old.
 */
export const locationPoints = pgTable(
  'location_points',
  {
    tripId: uuid('trip_id').notNull(),
    userId: uuid('user_id').notNull(),
    recordedAt: time('recorded_at').notNull(),
    location: point('location').notNull(),
    accuracyM: real('accuracy_m').notNull(),
    speed: real('speed'),
    heading: real('heading'),
  },
  (table) => [
    // Also refuses the same point sent twice.
    primaryKey({ columns: [table.userId, table.recordedAt] }),
    index('location_points_trip_idx').on(table.tripId, table.recordedAt),
    index('location_points_location_idx').using('gist', table.location),
  ],
);

export const stopAlerts = pgTable(
  'stop_alerts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tripId: uuid('trip_id').references(() => trips.id, { onDelete: 'cascade' }),
    scheduledTripId: uuid('scheduled_trip_id').references(() => scheduledTrips.id, {
      onDelete: 'cascade',
    }),
    stopId: uuid('stop_id')
      .notNull()
      .references(() => stops.id),
    minutesBefore: smallint('minutes_before').notNull(),
    firedAt: time('fired_at'),
  },
  (table) => [
    check('stop_alerts_one_trip', sql`num_nonnulls(${table.tripId}, ${table.scheduledTripId}) = 1`),
    index('stop_alerts_trip_idx').on(table.tripId),
  ],
);

export const reports = pgTable('reports', {
  id: uuid('id').primaryKey().defaultRandom(),
  tripId: uuid('trip_id')
    .notNull()
    .references(() => trips.id, { onDelete: 'cascade' }),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  type: reportTypeEnum('type').notNull(),
  createdAt: time('created_at').notNull().defaultNow(),
});
