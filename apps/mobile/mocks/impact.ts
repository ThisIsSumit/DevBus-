import type { Impact } from '@devbus/shared';

import { DAY_MS, indiaDate } from '../src/lib/time';

import { UNA_ROUTE_ID } from './ids';

const STREAK = 6;

/** The numbers of 17-your-impact.png, with a streak that always ends today. */
export const impact: Impact = {
  peopleHelped: 312,
  tripsShared: 41,
  streakDays: STREAK,
  sharedDates: Array.from({ length: STREAK }, (_, index) =>
    indiaDate(Date.now() - (STREAK - 1 - index) * DAY_MS),
  ),
  badges: ['first_ride', 'monsoon_rider', 'hill_climber'],
  lastTrip: { routeId: UNA_ROUTE_ID, direction: 'inbound', peopleHelped: 14 },
};
