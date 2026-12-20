import { storage } from '../src/lib/mmkv';

const KEY = 'mockStart';
/** Long enough for every bus that is on its way to your stop to get there. */
const KEPT_MS = 40 * 60_000;

/**
 * When the mock buses set off. Reopened within this time, the app finds them further along, as it
 * would with real ones. An alert can then go off while the app is closed, and still fit.
 */
export function mockStart(now = Date.now()) {
  const saved = storage.getNumber(KEY);
  if (saved !== undefined && saved <= now && now - saved < KEPT_MS) return saved;
  storage.set(KEY, now);
  return now;
}
