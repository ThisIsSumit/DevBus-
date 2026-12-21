import { dayOf, LATE_S, timetableAt } from '@devbus/shared';

import type { Trip } from '../location/match';
import type { Sign } from '../location/riders';

import {
  passedBetween,
  predict,
  speedOf,
  type History,
  type Place,
  type RouteStop,
} from './predict';

/** Once late, a bus stays late until it has caught up a minute more, so it does not flicker. */
const ON_TIME_AGAIN_S = LATE_S - 60;

/** A bus went by a stop. Milliseconds since 1970. */
export type Pass = { stopId: string; passedAt: number; timetableAt: number };

type Forecast = {
  trip: Trip;
  /** Every stop of the route. */
  stops: RouteStop[];
  bus: Place;
  /** Its place in the batch before, when there was one. */
  before?: Place;
  /** Its places of the last 5 minutes, this one included. */
  track: Place[];
  history: History;
  /** Late after the batch before. */
  wasLate: boolean;
  /** At its last stop: that counts as passing it. */
  arrived: boolean;
};

/** Everything the bus's new place tells: ETAs, how late it is, and the stops it went by. */
export function forecast({ trip, stops, bus, before, track, history, wasLate, arrived }: Forecast) {
  const sign: Sign = trip.direction === 'outbound' ? 1 : -1;
  const planned = timetableOf(trip);
  const times = arrived
    ? []
    : predict({ stops, bus, sign, liveSpeed: speedOf(track, sign), history });

  const next = times[0];
  const nextStop = next && stops.find(({ stopId }) => stopId === next[0]);
  const delayS = nextStop ? Math.round((next[1] - planned(nextStop.along)) / 1000) : null;
  const late = delayS === null ? wasLate : delayS >= (wasLate ? ON_TIME_AGAIN_S : LATE_S);

  const passed = before ? passedBetween(stops, before, bus, sign) : {};
  if (arrived) {
    const last = stops.findLast(({ along }) => along === trip.lastStopM);
    if (last && !(last.stopId in passed)) passed[last.stopId] = bus.at;
  }
  const passes: Pass[] = Object.entries(passed).map(([stopId, passedAt]) => ({
    stopId,
    passedAt,
    timetableAt: planned(stops.find((stop) => stop.stopId === stopId)!.along),
  }));

  return { times, delayS, late, passes };
}

/** When the timetable has the trip at a place along the road. */
export const timetableOf =
  (trip: Pick<Trip, 'serviceDate' | 'departTime' | 'firstStopM'>) => (along: number) =>
    timetableAt(dayOf(trip.serviceDate), trip.departTime, Math.abs(along - trip.firstStopM));
