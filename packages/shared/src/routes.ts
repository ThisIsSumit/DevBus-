import { z } from 'zod';

import { lat, lng } from './location';

export const position = z.object({ lat, lng });
export type Position = z.infer<typeof position>;

export const stop = position.extend({
  id: z.string().min(1),
  nameEn: z.string().min(1),
  nameHi: z.string().min(1),
});
export type Stop = z.infer<typeof stop>;

/** One of the answers of GET /stops/nearby, nearest first. */
export const nearbyStop = stop.extend({ distanceM: z.number().nonnegative() });
export type NearbyStop = z.infer<typeof nearbyStop>;

/** A stop as part of one route. */
export const routeStop = stop.extend({
  /** Metres from the start of the route's shape. */
  distanceAlongM: z.number().nonnegative(),
});
export type RouteStop = z.infer<typeof routeStop>;

const placeName = z.object({ en: z.string().min(1), hi: z.string().min(1) });
export type PlaceName = z.infer<typeof placeName>;

/** Answer of GET /routes/{id}; GET /routes lists them all. The same road is used both ways: see `direction`. */
export const route = z.object({
  id: z.string().min(1),
  code: z.string().min(1),
  nameEn: z.string().min(1),
  nameHi: z.string().min(1),
  /** The towns at the first and last point of the shape. */
  start: placeName,
  end: placeName,
  shape: z.array(position).min(2),
  lengthM: z.number().positive(),
  /** In the order of the shape. */
  stops: z.array(routeStop).min(2),
});
export type Route = z.infer<typeof route>;

/** outbound follows the shape from its first point, inbound comes back. */
export const DIRECTIONS = ['outbound', 'inbound'] as const;
export const direction = z.enum(DIRECTIONS);
export type Direction = z.infer<typeof direction>;

/** 1 is Monday, 7 is Sunday. */
export const dayOfWeek = z.number().int().min(1).max(7);

/** One line of the published timetable. */
export const scheduledTrip = z.object({
  id: z.string().min(1),
  routeId: z.string().min(1),
  direction,
  /** "HH:MM", India time, from the first stop in this direction. */
  departTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  daysOfWeek: z.array(dayOfWeek).min(1),
  operatorNote: z.string().nullable(),
});
export type ScheduledTrip = z.infer<typeof scheduledTrip>;

/** When the timetable brings a bus to one stop. */
export const scheduledArrival = z.object({
  scheduledTripId: z.string().min(1),
  routeId: z.string().min(1),
  direction,
  time: z.iso.datetime(),
});
export type ScheduledArrival = z.infer<typeof scheduledArrival>;

/** Answer of GET /stops/{id}/arrivals. Phase 5 adds the live buses. */
export const stopArrivals = z.object({
  /** The next 24 hours, soonest first. */
  scheduled: z.array(scheduledArrival),
});
export type StopArrivals = z.infer<typeof stopArrivals>;
