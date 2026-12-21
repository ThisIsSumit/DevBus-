import {
  AndroidImportance,
  AndroidNotificationVisibility,
  cancelScheduledNotificationAsync,
  dismissNotificationAsync,
  getAllScheduledNotificationsAsync,
  SchedulableTriggerInputTypes,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
  type SchedulableNotificationTriggerInput,
} from 'expo-notifications';
import { pushData } from '@devbus/shared';
import { Platform } from 'react-native';

import { colors } from '@/theme/tokens';

import { askOnBus } from '@/features/sharing/onBus';

import { showPushedArrival } from './push';
import { isSameReminder, type Reminder } from './reminders';

const CHANNELS = {
  arrivals: 'arrivals',
  late: 'late',
  shown: 'shown',
  sharing: 'sharing',
} as const;
/** Two long buzzes, to feel in a pocket on a noisy road. */
const ARRIVAL_BUZZ = [0, 500, 250, 500];

/** Room for a notification that comes just after the app's own alert. */
const OVERLAP_MS = 30_000;
/** Alerts the open app shows itself, and until when the ringing notification for them stays away. */
const shownInApp = new Map<string, number>();
export function showsInApp(id: string, at: number) {
  shownInApp.set(id, Math.max(at, Date.now()) + OVERLAP_MS);
}

/** Marks the quiet copy of an alert that the app has shown. */
const QUIET = 'shown:';

const HIDDEN = {
  shouldShowBanner: false,
  shouldShowList: false,
  shouldPlaySound: false,
  shouldSetBadge: false,
};

setNotificationHandler({
  // Only asked while the app is open. Closed, the phone always shows the notification.
  handleNotification: async ({ request: { identifier, content } }) => {
    // An arrival push from the server, as the phone's own reminders carry no alert id.
    const pushed = pushData.safeParse(content.data).data;
    if (pushed?.kind === 'trip') {
      if (showPushedArrival(pushed)) {
        const { tripId, stopId } = pushed;
        const told = { title: content.title ?? '', body: content.body ?? '' };
        noteShown({
          id: `push:${pushed.alertId}`,
          ...told,
          data: { kind: 'trip', tripId, stopId },
        });
      }
      return HIDDEN;
    }
    // The open app asks by itself.
    if (pushed?.kind === 'onBus') {
      askOnBus(pushed.tripId);
      return HIDDEN;
    }
    const quiet = identifier.startsWith(QUIET);
    const show = (shownInApp.get(identifier) ?? 0) < Date.now();
    return {
      shouldShowBanner: show && !quiet,
      shouldShowList: show,
      shouldPlaySound: show && !quiet,
      shouldSetBadge: false,
    };
  },
});

/** The kinds of notification a rider can set apart in the phone's settings. */
export async function nameChannels(names: Record<keyof typeof CHANNELS, string>) {
  if (Platform.OS !== 'android') return;
  const open = AndroidNotificationVisibility.PUBLIC;
  await setNotificationChannelAsync(CHANNELS.arrivals, {
    name: names.arrivals,
    importance: AndroidImportance.MAX,
    vibrationPattern: ARRIVAL_BUZZ,
    lockscreenVisibility: open,
  });
  await setNotificationChannelAsync(CHANNELS.late, {
    name: names.late,
    importance: AndroidImportance.HIGH,
    lockscreenVisibility: open,
  });
  await setNotificationChannelAsync(CHANNELS.sharing, {
    name: names.sharing,
    importance: AndroidImportance.HIGH,
    lockscreenVisibility: open,
  });
  await setNotificationChannelAsync(CHANNELS.shown, {
    name: names.shown,
    // Has its icon in the status bar, but does not drop down over the app's own alert.
    importance: AndroidImportance.DEFAULT,
    sound: null,
    enableVibrate: false,
    lockscreenVisibility: open,
  });
}

const contentOf = ({ title, body, data }: Omit<Reminder, 'when'>) => ({
  title,
  body,
  data,
  color: colors.pine,
  sound: 'default' as const,
});

/**
 * `alarmClock` is the only kind of alarm that phone makers' battery savers leave alone. A buzz that
 * comes minutes late is a missed bus.
 */
function triggerOf({ when }: Reminder): SchedulableNotificationTriggerInput {
  const options = { channelId: CHANNELS.arrivals, delivery: 'alarmClock' as const };
  const { WEEKLY, DATE } = SchedulableTriggerInputTypes;
  return 'at' in when
    ? { type: DATE, date: when.at, ...options }
    : { type: WEEKLY, ...when, ...options };
}

/** What this run of the app has handed to the phone. Empty at first, so each start renews it all. */
const scheduled = new Map<string, Reminder>();
// One after another, so an older list never overwrites a newer one.
let queue = Promise.resolve();

/** Makes the phone's alarms of one group match the list. Those in `keep` stay as they are. */
export function syncReminders(group: 'trip' | 'weekly', reminders: Reminder[], keep: string[]) {
  queue = queue
    .then(async () => {
      const wanted = new Set([...keep, ...reminders.map(({ id }) => id)]);
      const existing = await getAllScheduledNotificationsAsync();
      for (const { identifier } of existing) {
        if (identifier.startsWith(`${group}:`) && !wanted.has(identifier)) {
          await cancelScheduledNotificationAsync(identifier);
          scheduled.delete(identifier);
        }
      }
      for (const reminder of reminders) {
        const { id, when } = reminder;
        const past = 'at' in when && when.at <= Date.now();
        if (past || isSameReminder(scheduled.get(id), reminder)) continue;
        await scheduleNotificationAsync({
          identifier: id,
          content: contentOf(reminder),
          trigger: triggerOf(reminder),
        });
        scheduled.set(id, reminder);
      }
    })
    .catch((error: unknown) => console.warn('Could not schedule alerts', error));
}

/** After the phone starts to allow exact alarms: those set before are still inexact. */
export const forgetScheduled = () => scheduled.clear();

type Told = Omit<Reminder, 'when'>;

/** Shows it now. */
export function notifyLate(reminder: Told) {
  scheduleNotificationAsync({
    identifier: reminder.id,
    content: contentOf(reminder),
    trigger: { channelId: CHANNELS.late },
  }).catch(() => undefined);
}

/** Leaves an alert that the app shows itself in the notification bar too, without a second buzz. */
export function noteShown(reminder: Told) {
  // It may have rung just before the app was opened.
  dismissNotificationAsync(reminder.id).catch(() => undefined);
  scheduleNotificationAsync({
    identifier: `${QUIET}${reminder.id}`,
    content: { ...contentOf(reminder), sound: false },
    trigger: { channelId: CHANNELS.shown },
  }).catch(() => undefined);
}
