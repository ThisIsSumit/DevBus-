/** India has one time zone and no summer time, so the machine's own zone never matters. */
const INDIA_OFFSET_MS = 5.5 * 60 * 60_000;
export const DAY_MS = 24 * 60 * 60_000;

/** Read it with the UTC methods: they then give the date and time in India. */
export const indiaTime = (time: number) => new Date(time + INDIA_OFFSET_MS);

/** Midnight in India at the start of that day. */
export function startOfDay(time: number) {
  return Math.floor((time + INDIA_OFFSET_MS) / DAY_MS) * DAY_MS - INDIA_OFFSET_MS;
}

/** 1 is Monday, 7 is Sunday. */
export function weekday(time: number) {
  return indiaTime(time).getUTCDay() || 7;
}

/** Midnight in India at the start of a date such as "2026-12-21". */
export const dayOf = (date: string) => Date.parse(`${date}T00:00:00+05:30`);

/** "2026-12-21", the date in India. */
export const dateOf = (time: number) => indiaTime(time).toISOString().slice(0, 10);

/** 0 is Monday 00:00 to 01:00 in India, 167 is Sunday 23:00 to midnight: as in segment_times. */
export function hourOfWeek(time: number) {
  return (weekday(time) - 1) * 24 + indiaTime(time).getUTCHours();
}
