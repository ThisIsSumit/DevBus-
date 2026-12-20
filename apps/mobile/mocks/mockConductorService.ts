import type { DutyDay } from '@devbus/shared';

import {
  ConductorError,
  type ConductorService,
} from '../src/features/conductor/api/conductorService';

import { planJourney } from './journey';
import { routes } from './routes';
import { scheduledTrips } from './scheduledTrips';

const PIN = '1234';
const DELAY = 600;
const SHIFT_START = 7 * 60 + 30;
const REST_MINUTES = 20;
const TRIPS = 4;

/** Development only: accepts 1234 for every route. */
export const mockConductorService: ConductorService = {
  async verify({ pin }) {
    await new Promise((resolve) => setTimeout(resolve, DELAY));
    if (pin !== PIN) throw new ConductorError('wrongPin');
  },
  async getToday(routeId) {
    return { peopleToday: 38, trips: shiftOn(routeId) };
  },
};

/** There and back from 07:30. Always halfway through the shift, as in 21-conductor-on-duty.png. */
export function shiftOn(routeId: string): DutyDay['trips'] {
  const route = routes.find(({ id }) => id === routeId);
  if (!route) return [];
  const trips: Omit<DutyDay['trips'][number], 'status'>[] = [];
  let from = SHIFT_START;
  while (trips.length < TRIPS) {
    const direction = trips.length % 2 === 0 ? 'outbound' : 'inbound';
    const next = scheduledTrips.find(
      (trip) =>
        trip.routeId === routeId &&
        trip.direction === direction &&
        minutesOf(trip.departTime) >= from,
    );
    if (!next) break;
    trips.push({ scheduledTripId: next.id, direction, departTime: next.departTime });
    const duration = (planJourney(route, direction).at(-1)?.arrive ?? 0) / 60_000;
    from = minutesOf(next.departTime) + duration + REST_MINUTES;
  }
  const live = trips.length - 2;
  return trips.map((trip, index) => ({
    ...trip,
    status: index < live ? 'done' : index === live ? 'live' : 'next',
  }));
}

const minutesOf = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3));
