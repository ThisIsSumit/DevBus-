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
