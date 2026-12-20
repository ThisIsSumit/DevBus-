import type { Impact } from '@devbus/shared';

import type { ImpactService } from '../src/features/impact/api/impactService';
import { indiaDate } from '../src/lib/time';

import { impact } from './impact';

/** The design's numbers until the first trip of this session is shared. */
let current = impact;

export const mockImpactService: ImpactService = {
  async getImpact() {
    return current;
  },
};

export function addTrip(trip: NonNullable<Impact['lastTrip']>) {
  const today = indiaDate(Date.now());
  const first = !current.sharedDates.includes(today);
  const tripsShared = current.tripsShared + 1;
  current = {
    ...current,
    peopleHelped: current.peopleHelped + trip.peopleHelped,
    tripsShared,
    streakDays: current.streakDays + (first ? 1 : 0),
    sharedDates: first ? [...current.sharedDates, today] : current.sharedDates,
    badges: tripsShared === 50 ? [...current.badges, 'fifty_trips'] : current.badges,
    lastTrip: trip,
  };
}
