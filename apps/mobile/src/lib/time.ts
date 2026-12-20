/** India has one time zone and no summer time, so the phone's own zone never matters. */
const INDIA_OFFSET_MS = 5.5 * 60 * 60_000;
export const DAY_MS = 24 * 60 * 60_000;

const indiaTime = (time: number) => new Date(time + INDIA_OFFSET_MS);

/** "09:42", India time. */
export function formatClock(time: number) {
  return indiaTime(time).toISOString().slice(11, 16);
}

/** "2026-01-17", India time. */
export function indiaDate(time: number) {
  return indiaTime(time).toISOString().slice(0, 10);
}

/** Midnight in India at the start of that day. */
export function startOfDay(time: number) {
  return Math.floor((time + INDIA_OFFSET_MS) / DAY_MS) * DAY_MS - INDIA_OFFSET_MS;
}

export function minutesIntoDay(time: number) {
  return Math.floor((time - startOfDay(time)) / 60_000);
}

/** 1 is Monday, 7 is Sunday. */
export function weekday(time: number) {
  return indiaTime(time).getUTCDay() || 7;
}

/** Whole minutes left, rounded up: 06:58 reads as 7. Never below 1. */
export function minutesUntil(time: number, now: number) {
  return Math.max(1, Math.ceil((time - now) / 60_000));
}
