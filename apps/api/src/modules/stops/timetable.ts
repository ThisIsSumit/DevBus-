import { DAY_MS, startOfDay, weekday, type Direction, type ScheduledArrival } from '@devbus/shared';

/** For hill roads, with the halts at stops counted in. Phase 6: learned from segment_times. */
const AVERAGE_KMH = 35;
const METRES_PER_MS = AVERAGE_KMH / 3600;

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
};

/** When those buses should reach the stop in the next 24 hours, soonest first. */
export function nextArrivals(departures: Departure[], now: number): ScheduledArrival[] {
  const today = startOfDay(now);
  return departures
    .flatMap(({ departTime, daysOfWeek, distanceAlongM, startsAtM, ...trip }) => {
      const [hours = 0, minutes = 0] = departTime.split(':').map(Number);
      const ride = Math.abs(distanceAlongM - startsAtM) / METRES_PER_MS;
      const offset = (hours * 60 + minutes) * 60_000 + ride;
      // Yesterday's late buses can still arrive after midnight.
      return [today - DAY_MS, today, today + DAY_MS]
        .filter((day) => daysOfWeek.includes(weekday(day)))
        .map((day) => day + offset)
        .filter((time) => time >= now && time < now + DAY_MS)
        .map((time) => ({ ...trip, time }));
    })
    .sort((a, b) => a.time - b.time)
    .map((arrival) => ({ ...arrival, time: new Date(arrival.time).toISOString() }));
}
