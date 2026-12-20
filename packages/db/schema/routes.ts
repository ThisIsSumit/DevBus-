import {
  boolean,
  index,
  integer,
  pgTable,
  primaryKey,
  smallint,
  text,
  time as timeOfDay,
  uuid,
} from 'drizzle-orm/pg-core';

import { lineString, point } from './columns';

export const routes = pgTable('routes', {
  id: uuid('id').primaryKey().defaultRandom(),
  code: text('code').notNull().unique(),
  nameEn: text('name_en').notNull(),
  nameHi: text('name_hi').notNull(),
  /** Drawn once from a real trip. */
  shape: lineString('shape').notNull(),
  lengthM: integer('length_m').notNull(),
  active: boolean('active').notNull().default(true),
});

export const stops = pgTable(
  'stops',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    nameEn: text('name_en').notNull(),
    nameHi: text('name_hi').notNull(),
    location: point('location').notNull(),
  },
  (table) => [index('stops_location_idx').using('gist', table.location)],
);

export const routeStops = pgTable(
  'route_stops',
  {
    routeId: uuid('route_id')
      .notNull()
      .references(() => routes.id, { onDelete: 'cascade' }),
    stopId: uuid('stop_id')
      .notNull()
      .references(() => stops.id),
    seq: smallint('seq').notNull(),
    /** Along the shape; drives progress and ETA. */
    distanceAlongM: integer('distance_along_m').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.routeId, table.seq] }),
    index('route_stops_stop_idx').on(table.stopId),
  ],
);

export const scheduledTrips = pgTable(
  'scheduled_trips',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    routeId: uuid('route_id')
      .notNull()
      .references(() => routes.id, { onDelete: 'cascade' }),
    /** India time. */
    departTime: timeOfDay('depart_time').notNull(),
    /** 1 is Monday, 7 is Sunday. */
    daysOfWeek: smallint('days_of_week').array().notNull(),
    operatorNote: text('operator_note'),
  },
  (table) => [index('scheduled_trips_route_idx').on(table.routeId)],
);

/** Learned travel times. Anonymous, so they are kept. */
export const segmentTimes = pgTable(
  'segment_times',
  {
    routeId: uuid('route_id')
      .notNull()
      .references(() => routes.id, { onDelete: 'cascade' }),
    fromStop: uuid('from_stop')
      .notNull()
      .references(() => stops.id),
    toStop: uuid('to_stop')
      .notNull()
      .references(() => stops.id),
    /** 0 is Monday 00:00, 167 is Sunday 23:00. */
    hourOfWeek: smallint('hour_of_week').notNull(),
    p50S: integer('p50_s').notNull(),
    p90S: integer('p90_s').notNull(),
    samples: integer('samples').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.routeId, table.fromStop, table.toStop, table.hourOfWeek] }),
  ],
);
