import { z } from 'zod';

import { language, platform, riderMode } from './enums';
import { lat, lng } from './location';
import { dayOfWeek } from './routes';

/** The {id} in paths such as /routes/{id}. */
export const idParams = z.object({ id: z.uuid() });

/** Query of GET /stops/nearby. */
export const nearbyQuery = z.object({
  lat: z.coerce.number().pipe(lat),
  lng: z.coerce.number().pipe(lng),
});
export type NearbyQuery = z.infer<typeof nearbyQuery>;

/** Body of POST /trips/join: a departure of the timetable, or a trip that is already running. */
export const joinBody = z.union([
  z.strictObject({ scheduledTripId: z.uuid(), mode: riderMode }),
  z.strictObject({ tripId: z.uuid(), mode: riderMode }),
]);
export type JoinBody = z.infer<typeof joinBody>;

/** Answer of POST /trips/join. The points go to this trip. */
export const joinedTrip = z.object({ tripId: z.uuid() });
export type JoinedTrip = z.infer<typeof joinedTrip>;

const alert = {
  stopId: z.uuid(),
  minutesBefore: z.number().int().min(1).max(60),
  /** Also tell me when the bus is LATE_ALERT_S or more behind the timetable. */
  tellIfLate: z.boolean().default(true),
};

/**
 * Body of POST /alerts: for a bus that is running, or for a departure of the timetable on the days
 * it repeats. One trip alert for each bus and stop: setting it again changes it.
 */
export const alertBody = z.union([
  z.strictObject({ ...alert, tripId: z.uuid() }),
  z.strictObject({
    ...alert,
    scheduledTripId: z.uuid(),
    daysOfWeek: z.array(dayOfWeek).min(1).max(7),
    /** "To Una, morning". Without one, the route's towns. */
    label: z.string().trim().min(1).max(60).optional(),
  }),
]);
export type AlertBody = z.input<typeof alertBody>;

/** Body of PATCH /alerts/{id}: the switch of a repeating alert. */
export const alertChange = z.strictObject({ enabled: z.boolean() });
export type AlertChange = z.infer<typeof alertChange>;

/** Body of POST /alerts/{id}/snooze: go off again for that bus in a few minutes. */
export const snoozeBody = z.strictObject({
  tripId: z.uuid(),
  minutes: z.number().int().min(1).max(15),
});
export type SnoozeBody = z.infer<typeof snoozeBody>;

/** Body of POST /devices: where to send this phone's push notifications, and in which language. */
export const deviceBody = z.strictObject({
  pushToken: z.string().regex(/^Expo(nent)?PushToken\[[^\]]+\]$/),
  platform,
  lang: language,
});
export type DeviceBody = z.infer<typeof deviceBody>;
