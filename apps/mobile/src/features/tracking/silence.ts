const MINUTE = 60_000;

/**
 * Whole minutes since a bus was last heard of. From 1 on it is not called live any more: a bus that
 * drives reports every few seconds, and one that stands still about every 40.
 */
export function minutesSilent(updatedAt: string, now: number) {
  // The phone's clock can be behind the server's.
  return Math.max(0, Math.floor((now - Date.parse(updatedAt)) / MINUTE));
}
