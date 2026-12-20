import { DAY_MS, indiaTime, startOfDay, weekday } from '@devbus/shared';

export { DAY_MS, startOfDay, weekday };

/** "09:42", India time. */
export function formatClock(time: number) {
  return indiaTime(time).toISOString().slice(11, 16);
}

/** "2026-01-17", India time. */
export function indiaDate(time: number) {
  return indiaTime(time).toISOString().slice(0, 10);
}

export function minutesIntoDay(time: number) {
  return Math.floor((time - startOfDay(time)) / 60_000);
}

/** Whole minutes left, rounded up: 06:58 reads as 7. Never below 1. */
export function minutesUntil(time: number, now: number) {
  return Math.max(1, Math.ceil((time - now) / 60_000));
}
