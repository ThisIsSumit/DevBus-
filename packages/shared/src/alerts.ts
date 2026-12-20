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
