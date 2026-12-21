import type { Route } from '@devbus/shared';
import { useEffect, useEffectEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { confidenceLevel } from '@/features/bus/trip';
import { useHeadingText } from '@/features/map/hooks/useHeadingText';
import { headingAt } from '@/features/tracking/arrivals';
import { useLiveBusesWithProgress } from '@/features/tracking/hooks/useLiveBuses';
import { useRoutes } from '@/features/tracking/hooks/useTransit';
import { useLanguage } from '@/i18n';
import { formatClock, minutesUntil } from '@/lib/time';

import { useAlertAccess } from '../access';
import { showArrival } from '../arrival';
import { noteShown, notifyLate, showsInApp, syncReminders } from '../notifications';
import { usePushReady } from '../push';
import { checkLate, tripReminderId, type Reminder } from '../reminders';
import { buzzTime, type SavedAlert } from '../savedAlert';
import {
  changeTripAlert,
  forgetTripAlert,
  useAllTripAlerts,
  useFollowedRoutes,
} from '../tripAlerts';

const MINUTE = 60_000;
const NO_ROUTES: Route[] = [];

/**
 * Follows the buses that have an alert. With `showHere` the app shows an alert itself when its
 * moment comes and leaves a quiet copy in the notification bar; otherwise the alert waits, and the
 * phone's notification does the telling: a push from the server for an alert saved there, else
 * the phone's own alarm.
 */
export function useTripReminders(showHere: boolean) {
  const { t } = useTranslation();
  const language = useLanguage();
  const headingText = useHeadingText();
  const { data: routes = NO_ROUTES } = useRoutes();
  const exact = useAlertAccess((access) => access.exact);
  const pushReady = usePushReady(({ ready }) => ready);
  const pushed = ({ serverId }: SavedAlert) => pushReady && serverId !== undefined;

  const alerts = useAllTripAlerts().filter(({ firedAt }) => firedAt === null);
  const { buses, loading, failed } = useLiveBusesWithProgress(useFollowedRoutes(), true);

  const watched = alerts.map((alert) => {
    const bus = buses.find(({ position }) => position.tripId === alert.tripId);
    const eta = bus?.etas[alert.stopId];
    const route = routes.find(({ id }) => id === alert.routeId);
    const stop = route?.stops.find(({ id }) => id === alert.stopId);
    const time = eta ? Date.parse(eta) : undefined;
    if (!bus || !time || !route || !stop) return { alert, time };
    const texts = {
      bus: headingText(headingAt(route, bus.direction, alert.stopId)),
      stop: language === 'hi' ? stop.nameHi : stop.nameEn,
      clock: formatClock(time),
      confidence: t(`bus.confidence.${confidenceLevel(bus)}`).toLowerCase(),
    };
    return { alert, time, texts };
  });

  const reminders = watched.flatMap(({ alert, time, texts }): Reminder[] => {
    if (!time || !texts || pushed(alert)) return [];
    const at = buzzTime(alert, time);
    return [
      {
        id: tripReminderId(alert),
        title: t('notify.trip', { n: minutesUntil(time, at) }),
        body: t('notify.tripDetail', texts),
        data: { kind: 'trip', tripId: alert.tripId, stopId: alert.stopId },
        when: { at },
      },
    ];
  });
  // Still loading: the phone keeps what an earlier run has set.
  const unknown = alerts
    .filter((alert) => !pushed(alert))
    .map(tripReminderId)
    .filter((id) => !reminders.some((reminder) => reminder.id === id));

  const key = JSON.stringify([reminders, unknown]);
  const sync = useEffectEvent(() => syncReminders('trip', reminders, unknown));
  useEffect(() => sync(), [exact, key]);

  const next = watched
    .flatMap(({ alert, time }) => (time ? [{ alert, time, at: buzzTime(alert, time) }] : []))
    .sort((a, b) => a.at - b.at)[0];
  const { alert, time, at } = next ?? {};
  const note = useEffectEvent((id: string) => {
    const reminder = reminders.find((item) => item.id === id);
    if (reminder) noteShown(reminder);
  });
  useEffect(() => {
    if (!showHere || !alert || !time || !at) return;
    const id = tripReminderId(alert);
    showsInApp(id, at);
    return runAt(at, () => {
      note(id);
      changeTripAlert(alert, { firedAt: new Date().toISOString() });
      showArrival({ ...alert, snoozedUntil: undefined, time });
    });
  }, [alert, at, showHere, time]);

  // The bus has passed the stop, or its trip has ended.
  const over = loading || failed ? undefined : watched.find((item) => !item.time)?.alert;
  useEffect(() => {
    // The server stops by itself, and the bus may come back after a stretch without signal.
    if (over) forgetTripAlert(over);
  }, [over]);

  const tellLate = useEffectEvent(() => {
    for (const { alert: waiting, time: arrives, texts } of watched) {
      const check = arrives && texts && checkLate(waiting, arrives);
      if (!check) continue;
      changeTripAlert(waiting, check.change);
      // The server tells it too.
      if (!check.late || pushed(waiting)) continue;
      const n = Math.round((arrives - (waiting.expectedAt ?? arrives)) / MINUTE);
      notifyLate({
        id: `late:${waiting.id}`,
        title: t('notify.late'),
        body: t('notify.lateDetail', { ...texts, n }),
        data: { kind: 'late', tripId: waiting.tripId, stopId: waiting.stopId },
      });
    }
  });
  useEffect(() => tellLate(), [key]);
}

/** Right away when that moment has passed. Returns the function that cancels it. */
function runAt(moment: number, run: () => void) {
  const timer = setTimeout(run, Math.max(0, moment - Date.now()));
  return () => clearTimeout(timer);
}
