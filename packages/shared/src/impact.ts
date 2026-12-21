import { z } from 'zod';

import { direction } from './routes';

export const BADGES = ['first_ride', 'monsoon_rider', 'hill_climber', 'fifty_trips'] as const;
export const badge = z.enum(BADGES);
export type Badge = z.infer<typeof badge>;

/** Trips shared for "Hill climber" and "50 trips". */
export const HILL_CLIMBER_TRIPS = 10;
export const FIFTY_TRIPS = 50;
/** "Monsoon rider": a trip shared in July, August or September, India time. */
export const MONSOON_MONTHS = [7, 8, 9];
/** A ride shorter than this was a mistake, not a trip shared. */
export const SHORTEST_TRIP_MS = 2 * 60_000;

/** Answer of GET /me/impact. */
export const impact = z.object({
  /** Everyone helped on all trips: see lastTrip.peopleHelped. */
  peopleHelped: z.number().int().nonnegative(),
  tripsShared: z.number().int().nonnegative(),
  /** Days in a row with a shared trip, up to today; today may still come. */
  streakDays: z.number().int().nonnegative(),
  /** Days with at least one shared trip in the last two weeks, India time, oldest first. */
  sharedDates: z.array(z.iso.date()),
  badges: z.array(badge),
  lastTrip: z
    .object({
      tripId: z.string().min(1),
      routeId: z.string().min(1),
      direction,
      /**
       * Other people who opened this bus in the app, or had an alert for it, while the rider was
       * sharing it.
       */
      peopleHelped: z.number().int().nonnegative(),
      /** Badges this trip earned. */
      newBadges: z.array(badge),
    })
    .nullable(),
});
export type Impact = z.infer<typeof impact>;
