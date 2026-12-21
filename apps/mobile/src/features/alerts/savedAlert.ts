import { tripAlert } from '@devbus/shared';
import { z } from 'zod';

const MINUTE = 60_000;
/** Trips last a few hours, so an older alert belongs to a bus that is long gone. */
const KEPT_MS = 12 * 60 * MINUTE;

/** Choices on the sheet. */
export const ALERT_MINUTES = [2, 5, 10, 15] as const;
export const DEFAULT_MINUTES = 5;

/** A trip alert, with what the phone needs to keep an eye on the bus by itself. */
export const savedAlert = tripAlert.extend({
  routeId: z.string().min(1),
  /** Milliseconds since 1970, as is the next one. */
  savedAt: z.number(),
  snoozedUntil: z.number().optional(),
  /** When the bus was first expected, to know how late it has become. */
  expectedAt: z.number().optional(),
  toldLate: z.boolean().optional(),
  /** Its id on the server, once saved there. `id` is the phone's own. */
  serverId: z.string().optional(),
});
export type SavedAlert = z.infer<typeof savedAlert>;

/** Reads what was saved. Anything old or unexpected is left out. */
export function parseAlerts(saved: string | undefined, now: number): SavedAlert[] {
  try {
    const value: unknown = JSON.parse(saved ?? '[]');
    if (!Array.isArray(value)) return [];
    return value.flatMap((item) => {
      const { data } = savedAlert.safeParse(item);
      return data && now - data.savedAt < KEPT_MS ? [data] : [];
    });
  } catch {
    return [];
  }
}

/** When to buzz for a bus that arrives at `time`. */
export const buzzTime = (
  { minutesBefore, snoozedUntil = 0 }: Pick<SavedAlert, 'minutesBefore' | 'snoozedUntil'>,
  time: number,
) => Math.max(time - minutesBefore * MINUTE, snoozedUntil);

/** Picked at first: 5 minutes, or 2 when the bus is already nearer than that. */
export function suggestedMinutes(time: number, now: number) {
  const left = time - now;
  return left <= DEFAULT_MINUTES * MINUTE && left > ALERT_MINUTES[0] * MINUTE
    ? ALERT_MINUTES[0]
    : DEFAULT_MINUTES;
}

/** "5:00". Rounded up, so it starts at the full time and reaches 0:00 as the bus arrives. */
export function formatLeft(milliseconds: number) {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
