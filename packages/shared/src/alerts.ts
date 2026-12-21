import { z } from 'zod';

import { dayOfWeek } from './routes';

const base = z.object({
  id: z.string().min(1),
  stopId: z.string().min(1),
  minutesBefore: z.number().int().positive(),
  /** Also tell me when the bus is 10 or more minutes behind. */
  tellIfLate: z.boolean(),
});

/** For one bus, today. */
export const tripAlert = base.extend({
  kind: z.literal('trip'),
  tripId: z.string().min(1),
  routeId: z.string().min(1),
  firedAt: z.iso.datetime().nullable(),
});
export type TripAlert = z.infer<typeof tripAlert>;

/** For the same departure every week. */
export const repeatingAlert = base.extend({
  kind: z.literal('repeating'),
  scheduledTripId: z.string().min(1),
  /** When the timetable brings that bus to the stop: "HH:MM", India time. */
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  label: z.string().min(1),
  daysOfWeek: z.array(dayOfWeek).min(1),
  enabled: z.boolean(),
});
export type RepeatingAlert = z.infer<typeof repeatingAlert>;

export const stopAlert = z.discriminatedUnion('kind', [tripAlert, repeatingAlert]);
export type StopAlert = z.infer<typeof stopAlert>;

/** Answer of GET /alerts: the rider's own, trip alerts first. */
export const alertList = z.object({ alerts: z.array(stopAlert) });
export type AlertList = z.infer<typeof alertList>;

/** A bus this much behind the timetable is "running late", for alerts that tell it. */
export const LATE_ALERT_S = 10 * 60;

/**
 * What a push notification of an alert carries, to open the right screen when it is tapped, or
 * to show the app's own alert when it comes while the app is open.
 */
export const pushData = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('trip'),
    alertId: z.string().min(1),
    /** The alert is for that departure every week, not for this bus alone. */
    repeating: z.boolean(),
    tripId: z.string().min(1),
    routeId: z.string().min(1),
    stopId: z.string().min(1),
    minutesBefore: z.number().int().positive(),
    tellIfLate: z.boolean(),
    /** When the bus is expected at the stop. */
    time: z.iso.datetime(),
  }),
  z.object({
    kind: z.literal('late'),
    alertId: z.string().min(1),
    tripId: z.string().min(1),
    stopId: z.string().min(1),
  }),
  /** A repeating alert whose bus nobody shares: from the timetable, so there is no bus to open. */
  z.object({ kind: z.literal('weekly'), alertId: z.string().min(1), stopId: z.string().min(1) }),
  /** "Are you on this bus?": the rider's phone is far from where the others put it. */
  z.object({ kind: z.literal('onBus'), tripId: z.string().min(1) }),
]);
export type PushData = z.infer<typeof pushData>;
