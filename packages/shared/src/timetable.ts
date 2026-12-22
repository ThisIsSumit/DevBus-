import { z } from 'zod';

import { timetableAt, usualDelayS, type UsualDelay } from './ride';
import { scheduledTrip, type Direction, type Route, type ScheduledArrival } from './routes';
import { dateOf, DAY_MS, startOfDay, weekday } from './time';

/** One departure of the timetable, with its usual delay. */
export const timetableDeparture = scheduledTrip.extend({
  /** Seconds behind the timetable, over the last 4 weeks. */
  typicalDelayS: z.number().int().nullable(),
  /** The runs it was learned from. */
  delaySamples: z.number().int().nonnegative(),
});
export type TimetableDeparture = z.infer<typeof timetableDeparture>;

/** Answer of GET /timetable: every departure of every route, for the phone to keep. */
export const timetable = z.object({ departures: z.array(timetableDeparture) });
export type Timetable = z.infer<typeof timetable>;

/** A departure in the timetable, seen from one stop on its route. */
export type DepartureAtStop = {
  scheduledTripId: string;
  routeId: string;
  direction: Direction;
  /** "08:30" or "08:30:00", India time, from the first stop in this direction. */
  departTime: string;
  daysOfWeek: number[];
  /** Where the stop is, from the start of the shape. */
  distanceAlongM: number;
  /** The first stop in this direction, measured the same way. */
  startsAtM: number;
} & UsualDelay;

/**
 * When those buses should reach the stop in the next 24 hours, with their usual delay, soonest
 * first. Yesterday's late buses can still arrive after midnight.
 */
export function nextArrivals(departures: DepartureAtStop[], now: number): ScheduledArrival[] {
  return departures
    .flatMap((departure) =>
      runsAround(departure.daysOfWeek, now).map((day) => {
        const { scheduledTripId, routeId, direction, departTime } = departure;
        const planned = timetableAt(
          day,
          departTime,
          Math.abs(departure.distanceAlongM - departure.startsAtM),
        );
        const delayS = usualDelayS(departure);
        const time = planned + (delayS ?? 0) * 1000;
        return {
          scheduledTripId,
          routeId,
          direction,
          serviceDate: dateOf(day),
          time,
          timetableTime: planned,
          delayS,
        };
      }),
    )
    .filter(({ time }) => time >= now && time < now + DAY_MS)
    .sort((a, b) => a.time - b.time)
    .map(({ time, timetableTime, ...arrival }) => ({
      ...arrival,
      time: new Date(time).toISOString(),
      timetableTime: new Date(timetableTime).toISOString(),
    }));
}

/** The service days, yesterday to tomorrow, on which a departure runs. */
export function runsAround(daysOfWeek: number[], now: number) {
  const today = startOfDay(now);
  return [today - DAY_MS, today, today + DAY_MS].filter((day) => daysOfWeek.includes(weekday(day)));
}

/**
 * The same from the routes and the timetable that the phone keeps, without a network: every bus of
 * the timetable that should reach the stop in the next 24 hours. Unlike the server, it cannot know
 * which of them someone shares, nor which were cancelled.
 */
export function timetableAtStop(
  stopId: string,
  routes: Route[],
  departures: TimetableDeparture[],
  now: number,
) {
  const atStop = routes.flatMap((route) => {
    const stop = route.stops.find(({ id }) => id === stopId);
    if (!stop) return [];
    const first = route.stops[0]?.distanceAlongM ?? 0;
    const last = route.stops.at(-1)?.distanceAlongM ?? route.lengthM;
    return departures
      .filter(({ routeId }) => routeId === route.id)
      .map((departure): DepartureAtStop => ({
        scheduledTripId: departure.id,
        routeId: route.id,
        direction: departure.direction,
        departTime: departure.departTime,
        daysOfWeek: departure.daysOfWeek,
        distanceAlongM: stop.distanceAlongM,
        startsAtM: departure.direction === 'outbound' ? first : last,
        typicalDelayS: departure.typicalDelayS,
        delaySamples: departure.delaySamples,
      }));
  });
  return nextArrivals(atStop, now);
}
