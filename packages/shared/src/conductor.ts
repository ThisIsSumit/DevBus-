import { z } from 'zod';

import { direction } from './routes';

export const PIN_LENGTH = 4;

/** Body of POST /conductor/verify. The PIN comes from the depot coordinator. */
export const conductorVerifyBody = z.strictObject({
  pin: z.string().regex(new RegExp(`^\\d{${PIN_LENGTH}}$`)),
  /** The route this conductor usually works on. */
  routeId: z.uuid(),
});
export type ConductorVerifyBody = z.infer<typeof conductorVerifyBody>;

/**
 * Answer of POST /conductor/verify: an access token that says "conductor". The refresh token
 * stays as it was.
 */
export const conductorVerified = z.object({ accessToken: z.string().min(1) });
export type ConductorVerified = z.infer<typeof conductorVerified>;

/** Body of POST /admin/conductor-pins. The server picks the PIN. */
export const conductorPinBody = z.strictObject({
  /** Whose conductors use it, as "Hamirpur depot". */
  depot: z.string().trim().min(1).max(60),
  validDays: z.number().int().min(1).max(90).default(30),
});
export type ConductorPinBody = z.input<typeof conductorPinBody>;

/** Answer of POST /admin/conductor-pins. The PIN is shown this once; only its hash is kept. */
export const conductorPin = z.object({
  id: z.string().min(1),
  pin: z.string().regex(new RegExp(`^\\d{${PIN_LENGTH}}$`)),
  depot: z.string().min(1),
  expiresAt: z.iso.datetime(),
});
export type ConductorPin = z.infer<typeof conductorPin>;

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
