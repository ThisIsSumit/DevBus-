import type { RepeatingAlert } from '@devbus/shared';

import { DAY_MS, startOfDay, weekday } from '../../lib/time';

const MINUTE = 60_000;
const WEEK = 7;
/** This many days in a row read as a range: "Mon–Fri". */
const RANGE = 3;

/** When a repeating alert buzzes next, and when its bus comes. In milliseconds since 1970. */
export function nextTime(
  {
    time,
    daysOfWeek,
    minutesBefore,
  }: Pick<RepeatingAlert, 'time' | 'daysOfWeek' | 'minutesBefore'>,
  now: number,
) {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  const today = startOfDay(now);
  // Today's may be over, so the same day next week counts too.
  for (let day = 0; day <= WEEK; day++) {
    const start = today + day * DAY_MS;
    const busAt = start + (hours * 60 + minutes) * MINUTE;
    const buzzAt = busAt - minutesBefore * MINUTE;
    if (daysOfWeek.includes(weekday(start)) && buzzAt > now) return { buzzAt, busAt };
  }
  return undefined;
}

/** "Mon–Fri" or "Sat, Sun". 1 is Monday; `name` gives the short name of a day. */
export function daysText(daysOfWeek: number[], name: (day: number) => string) {
  const days = [...new Set(daysOfWeek)].sort((a, b) => a - b);
  const groups: { first: number; last: number }[] = [];
  for (const day of days) {
    const group = groups.at(-1);
    if (group?.last === day - 1) group.last = day;
    else groups.push({ first: day, last: day });
  }
  return groups
    .flatMap(({ first, last }) => {
      if (last - first + 1 >= RANGE) return [`${name(first)}–${name(last)}`];
      return first === last ? [name(first)] : [name(first), name(last)];
    })
    .join(', ');
}

/** "17:45" as the design writes it on an alert: "5:45". */
export function shortClock(clock: string) {
  const hours = Number(clock.slice(0, 2));
  return `${hours % 12 || 12}:${clock.slice(3)}`;
}
