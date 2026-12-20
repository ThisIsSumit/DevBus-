import { z } from 'zod';

import { direction } from './routes';

export const PIN_LENGTH = 4;

/** Body of POST /conductor/verify. The PIN comes from the depot coordinator. */
export const conductorVerifyBody = z.object({
  pin: z.string().regex(new RegExp(`^\\d{${PIN_LENGTH}}$`)),
  /** The route this conductor usually works on. */
  routeId: z.string().min(1),
});
export type ConductorVerifyBody = z.infer<typeof conductorVerifyBody>;

/** One departure of a conductor's shift. */
export const dutyTrip = z.object({
  scheduledTripId: z.string().min(1),
  direction,
  /** "HH:MM", India time. */
  departTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  status: z.enum(['done', 'live', 'next']),
});
export type DutyTrip = z.infer<typeof dutyTrip>;

/** Answer of GET /conductor/today. */
export const dutyDay = z.object({
  /** People who looked at this conductor's bus today. */
  peopleToday: z.number().int().nonnegative(),
  trips: z.array(dutyTrip),
});
export type DutyDay = z.infer<typeof dutyDay>;
