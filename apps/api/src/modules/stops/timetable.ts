import {
  dateOf,
  DAY_MS,
  startOfDay,
  timetableAt,
  usualDelayS,
  weekday,
  type Direction,
  type ScheduledArrival,
  type UsualDelay,
} from '@devbus/shared';

/** A departure in the timetable, seen from one stop on its route. */
export type Departure = {
  scheduledTripId: string;
  routeId: string;
  direction: Direction;
  /** "08:30:00", India time, from the first stop in this direction. */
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
export function nextArrivals(departures: Departure[], now: number): ScheduledArrival[] {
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
