import { z } from 'zod';

import { lat, lng } from './location';
import { direction } from './routes';

/** Redis hash with the place of one live bus. Gone once its trip is completed. */
export const busKey = (tripId: string) => `bus:${tripId}`;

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
  /** 0 to 1. Below LOW_CONFIDENCE for one rider alone. */
  confidence: z.coerce.number().min(0).max(1),
  /** When the bus was there, by the clock of the riders' phones. */
  updated_at: z.iso.datetime(),
});
export type BusState = z.infer<typeof busState>;
