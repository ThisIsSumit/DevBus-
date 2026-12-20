import { z } from 'zod';

import { direction } from './routes';

export const badge = z.enum(['first_ride', 'monsoon_rider', 'hill_climber', 'fifty_trips']);
export type Badge = z.infer<typeof badge>;

/** Answer of GET /me/impact. */
export const impact = z.object({
  peopleHelped: z.number().int().nonnegative(),
  tripsShared: z.number().int().nonnegative(),
  streakDays: z.number().int().nonnegative(),
  /** Recent days with at least one shared trip, India time, oldest first. */
  sharedDates: z.array(z.iso.date()),
  badges: z.array(badge),
  lastTrip: z
    .object({
      routeId: z.string().min(1),
      direction,
      peopleHelped: z.number().int().nonnegative(),
    })
    .nullable(),
});
export type Impact = z.infer<typeof impact>;
