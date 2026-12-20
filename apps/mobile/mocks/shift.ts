import type { DutyDay, Route } from '@devbus/shared';

import type { Departure } from './departures';
import { planJourney } from './journey';

const SHIFT_START = 7 * 60 + 30;
const REST_MINUTES = 20;
const TRIPS = 4;

/** There and back from 07:30. Always halfway through the shift, as in 21-conductor-on-duty.png. */
export function shiftOn(route: Route, departures: Departure[]): DutyDay['trips'] {
  const trips: Omit<DutyDay['trips'][number], 'status'>[] = [];
  let from = SHIFT_START;
  while (trips.length < TRIPS) {
    const direction = trips.length % 2 === 0 ? 'outbound' : 'inbound';
    const next = departures.find(
      (trip) => trip.direction === direction && minutesOf(trip.departTime) >= from,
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
