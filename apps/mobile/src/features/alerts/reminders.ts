import type { RepeatingAlert } from '@devbus/shared';
import { z } from 'zod';

import { nextTime } from './repeating';
import type { SavedAlert } from './savedAlert';

/** The app promises to tell when a bus is this much behind. */
export const LATE_MS = 10 * 60_000;

/** What a notification carries, to open the right screen when it is tapped. */
const reminderData = z.discriminatedUnion('kind', [
  z.object({ kind: z.enum(['trip', 'late']), tripId: z.string(), stopId: z.string() }),
  z.object({ kind: z.literal('weekly'), stopId: z.string() }),
]);
export type ReminderData = z.infer<typeof reminderData>;

export const readReminder = (data: unknown) => reminderData.safeParse(data).data;

/** On the phone's own clock, as its weekly alarms are. 1 is Sunday. */
export type WeeklyTime = { weekday: number; hour: number; minute: number };

/** A notification the phone shows by itself, also while the app is closed. */
export type Reminder = {
  /** Starts with its group: "trip:…" or "weekly:…". */
  id: string;
  title: string;
  body: string;
  data: ReminderData;
  /** Once, in milliseconds since 1970, or every week. */
  when: { at: number } | WeeklyTime;
};

export const tripReminderId = ({ id }: Pick<SavedAlert, 'id'>) => `trip:${id}`;

/** One for each day of the alert. The bus may come after midnight, and the buzz before it. */
export function weeklyTimes(alert: RepeatingAlert, now: number) {
  return [...new Set(alert.daysOfWeek)].flatMap((day) => {
    const next = nextTime({ ...alert, daysOfWeek: [day] }, now);
    if (!next) return [];
    const buzz = new Date(next.buzzAt);
    const when = { weekday: buzz.getDay() + 1, hour: buzz.getHours(), minute: buzz.getMinutes() };
    return [{ id: `weekly:${alert.id}:${day}`, when }];
  });
}

/** The alert as it should be saved now that its bus arrives at `time`, and whether to tell. */
export function checkLate(alert: SavedAlert, time: number) {
  const { tellIfLate, toldLate, expectedAt } = alert;
  if (expectedAt === undefined) return { change: { expectedAt: time }, late: false };
  if (!tellIfLate || toldLate || time - expectedAt < LATE_MS) return undefined;
  return { change: { toldLate: true }, late: true };
}

/** Small corrections of the arrival time are not worth a new alarm. */
const CLOSE_ENOUGH_MS = 15_000;

export function isSameReminder(a: Reminder | undefined, b: Reminder) {
  if (!a || a.title !== b.title || a.body !== b.body) return false;
  if ('at' in a.when && 'at' in b.when) {
    return Math.abs(a.when.at - b.when.at) < CLOSE_ENOUGH_MS;
  }
  return JSON.stringify(a.when) === JSON.stringify(b.when);
}
