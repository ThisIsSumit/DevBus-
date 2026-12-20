import { DAY_MS, indiaDate, weekday } from '../../lib/time';

export type WeekDay = {
  /** 1 is Monday. */
  weekday: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  shared: boolean;
  when: 'past' | 'today' | 'future';
};

/** This week from Monday to Sunday, India time. */
export function weekOf(now: number, sharedDates: string[]): WeekDay[] {
  const today = weekday(now);
  return ([1, 2, 3, 4, 5, 6, 7] as const).map((day) => ({
    weekday: day,
    shared: sharedDates.includes(indiaDate(now + (day - today) * DAY_MS)),
    when: day < today ? 'past' : day === today ? 'today' : 'future',
  }));
}
