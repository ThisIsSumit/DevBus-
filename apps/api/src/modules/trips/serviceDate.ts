import { DAY_MS, indiaTime, startOfDay, weekday } from '@devbus/shared';

type Departure = { departTime: string; daysOfWeek: number[] };

/**
 * The day, as "2026-01-17", of the run someone is on: the one that sets off closest to now. A late bus
 * can still be on the road after midnight, so that is not always today.
 */
export function serviceDateOf({ departTime, daysOfWeek }: Departure, now: number) {
  const [hours = 0, minutes = 0] = departTime.split(':').map(Number);
  const offset = (hours * 60 + minutes) * 60_000;
  const today = startOfDay(now);
  const gap = (day: number) => Math.abs(day + offset - now);
  const [nearest] = [today - DAY_MS, today, today + DAY_MS]
    .filter((day) => daysOfWeek.includes(weekday(day)))
    .sort((a, b) => gap(a) - gap(b));
  return nearest === undefined ? undefined : indiaTime(nearest).toISOString().slice(0, 10);
}
