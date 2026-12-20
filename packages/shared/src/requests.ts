import { z } from 'zod';

import { riderMode } from './enums';
import { lat, lng } from './location';

/** The {id} in paths such as /routes/{id}. */
export const idParams = z.object({ id: z.uuid() });

/** Query of GET /stops/nearby. */
export const nearbyQuery = z.object({
  lat: z.coerce.number().pipe(lat),
  lng: z.coerce.number().pipe(lng),
});
export type NearbyQuery = z.infer<typeof nearbyQuery>;

/** Body of POST /trips/join. */
export const joinBody = z.object({ scheduledTripId: z.uuid(), mode: riderMode });
export type JoinBody = z.infer<typeof joinBody>;

const alert = { stopId: z.uuid(), minutesBefore: z.number().int().min(1).max(60) };

/** Body of POST /alerts: for a bus that is running, or for a departure in the timetable. */
export const alertBody = z.union([
  z.strictObject({ ...alert, tripId: z.uuid() }),
  z.strictObject({ ...alert, scheduledTripId: z.uuid() }),
]);
export type AlertBody = z.infer<typeof alertBody>;
