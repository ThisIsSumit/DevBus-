import { z } from 'zod';

import type { BusPosition } from './events';
import { lat, lng } from './location';
import { direction } from './routes';

/** Redis hash with the place of one live bus. Gone once its trip is completed. */
export const busKey = (tripId: string) => `bus:${tripId}`;

/** Redis hash of stop id to predicted arrival time, for the stops ahead of a live bus. */
export const etaKey = (tripId: string) => `eta:${tripId}`;

/** Redis hash of stop id to the time the bus went by, for the stops behind it. */
export const passedKey = (tripId: string) => `passed:${tripId}`;

/** Redis GEO set of the live buses of one route, by trip id. */
export const liveKey = (routeId: string) => `live:${routeId}`;

/** Reads the hash at busKey. Redis keeps every value as text, and an unknown heading as "". */
export const busState = z.object({
  route_id: z.uuid(),
  direction,
  lat: z.coerce.number().pipe(lat),
  lng: z.coerce.number().pipe(lng),
  /** Metres from the start of the route's shape, in both directions. */
  distance_along_m: z.coerce.number().nonnegative(),
  /** Metres per second. */
  speed: z.coerce.number().nonnegative(),
  heading: z.union([z.literal('').transform(() => null), z.coerce.number().min(0).max(360)]),
  sharers: z.coerce.number().int().positive(),
  /** Sharers with a trust score of at least TRUSTED. Missing in a hash from before it was kept. */
  trusted: z.coerce.number().int().nonnegative().default(0),
  /** 0 to 1: how sure the merge is of the place. */
  confidence: z.coerce.number().min(0).max(1),
  /** When the bus was there, by the clock of the riders' phones. */
  updated_at: z.iso.datetime(),
  /** delayed from LATE_S behind the timetable. */
  status: z.enum(['live', 'delayed']).default('live'),
  /** Seconds behind the timetable at the next stop, "" past the last one. */
  delay_s: z.union([z.literal('').transform(() => null), z.coerce.number().int()]).default(null),
});
export type BusState = z.infer<typeof busState>;

/** The same place, the way phones get it. */
export const toPosition = (tripId: string, bus: BusState): BusPosition => ({
  tripId,
  lat: bus.lat,
  lng: bus.lng,
  heading: bus.heading,
  distanceAlong: bus.distance_along_m,
  speed: bus.speed,
  sharers: bus.sharers,
  trusted: bus.trusted,
  confidence: bus.confidence,
  updatedAt: bus.updated_at,
});
