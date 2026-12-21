import {
  FULLNESS,
  REPORT_TYPES,
  RIDER_FLAG_REASONS,
  RIDER_MODES,
  TRIP_END_REASONS,
  TRIP_STATUSES,
} from '@devbus/shared';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  smallint,
  text,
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
export const fullnessEnum = pgEnum('fullness', FULLNESS);
export const riderFlagReasonEnum = pgEnum('rider_flag_reason', RIDER_FLAG_REASONS);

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
    /** Counted once the ride has ended: see packages/db/helped.ts. */
    peopleHelped: integer('people_helped'),
  },
  (table) => [
    primaryKey({ columns: [table.tripId, table.userId, table.joinedAt] }),
    index('trip_riders_user_idx').on(table.userId, table.joinedAt),
  ],
);

/** Someone had this live bus open in the app, by the minute. */
export const tripViews = pgTable(
  'trip_views',
  {
    tripId: uuid('trip_id')
      .notNull()
      .references(() => trips.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** To the minute: one row for each minute the bus was open. */
    viewedAt: time('viewed_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.tripId, table.userId, table.viewedAt] })],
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
    /** Also tell when the bus is 10 or more minutes late. */
    tellIfLate: boolean('tell_if_late').notNull().default(true),
    /** Only for a scheduled trip: the days it repeats on, 1 is Monday. */
    daysOfWeek: smallint('days_of_week').array(),
    /** Only for a scheduled trip, as the rider named it. */
    label: text('label'),
    /** The switch of a repeating alert. */
    enabled: boolean('enabled').notNull().default(true),
    /** Only for a trip alert: it went off. A repeating one remembers each run in Redis. */
    firedAt: time('fired_at'),
    /** Snoozed: goes off again from then. */
    snoozedUntil: time('snoozed_until'),
    createdAt: time('created_at').notNull().defaultNow(),
  },
  (table) => [
    check('stop_alerts_one_trip', sql`num_nonnulls(${table.tripId}, ${table.scheduledTripId}) = 1`),
    check(
      'stop_alerts_days',
      sql`(${table.scheduledTripId} is null) = (${table.daysOfWeek} is null)`,
    ),
    // One alert for each bus and stop: setting it again changes it.
    uniqueIndex('stop_alerts_trip_stop_idx').on(table.userId, table.tripId, table.stopId),
    index('stop_alerts_trip_idx').on(table.tripId),
    index('stop_alerts_scheduled_idx').on(table.scheduledTripId),
  ],
);

export const reports = pgTable(
  'reports',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tripId: uuid('trip_id')
      .notNull()
      .references(() => trips.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: reportTypeEnum('type').notNull(),
    /** Only for crowded. */
    fullness: fullnessEnum('fullness'),
    createdAt: time('created_at').notNull().defaultNow(),
  },
  (table) => [
    check('reports_fullness', sql`(${table.type} = 'crowded') = (${table.fullness} is not null)`),
    // The newest of each kind, for the live buses.
    index('reports_trip_idx').on(table.tripId, table.type, table.createdAt),
  ],
);

/** A rider the location worker doubted on a trip, once for each reason. */
export const riderFlags = pgTable(
  'rider_flags',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tripId: uuid('trip_id')
      .notNull()
      .references(() => trips.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    reason: riderFlagReasonEnum('reason').notNull(),
    createdAt: time('created_at').notNull().defaultNow(),
    /** Only off_bus: what the rider answered to "Are you on this bus?". Null until they do. */
    saidOnBus: boolean('said_on_bus'),
    answeredAt: time('answered_at'),
  },
  (table) => [
    uniqueIndex('rider_flags_once_idx').on(table.tripId, table.userId, table.reason),
    index('rider_flags_user_idx').on(table.userId, table.createdAt),
  ],
);
