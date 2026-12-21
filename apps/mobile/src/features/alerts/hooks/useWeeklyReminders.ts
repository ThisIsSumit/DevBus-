import type { Route } from '@devbus/shared';
import { useEffect, useEffectEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { useRoutes } from '@/features/tracking/hooks/useTransit';
import { useLanguage } from '@/i18n';

import { useAlertAccess } from '../access';
import { syncReminders } from '../notifications';
import { usePushReady } from '../push';
import { weeklyTimes, type Reminder } from '../reminders';

import { useRepeatingAlerts } from './useRepeatingAlerts';

const NO_ROUTES: Route[] = [];

/**
 * Hands the repeating alerts to the phone, which then rings every week by itself. They are saved on
 * the server, so once it can reach the phone, its pushes tell instead: by the live bus when there
 * is one.
 */
export function useWeeklyReminders() {
  const { t } = useTranslation();
  const language = useLanguage();
  const { data: routes = NO_ROUTES } = useRoutes();
  const { alerts, loaded } = useRepeatingAlerts();
  const exact = useAlertAccess((access) => access.exact);
  const pushReady = usePushReady((push) => push.ready);
  const ready = loaded && routes.length > 0;

  const sync = useEffectEvent(() => {
    const now = Date.now();
    const stops = routes.flatMap((route) => route.stops);
    const reminders = alerts
      .filter(({ enabled }) => enabled && !pushReady)
      .flatMap((alert): Reminder[] => {
        const stop = stops.find(({ id }) => id === alert.stopId);
        const title = t('notify.weekly', { name: alert.label, n: alert.minutesBefore });
        const body = t('notify.weeklyDetail', {
          clock: alert.time,
          stop: (language === 'hi' ? stop?.nameHi : stop?.nameEn) ?? '',
        });
        return weeklyTimes(alert, now).map((time) => ({
          ...time,
          title,
          body,
          data: { kind: 'weekly', stopId: alert.stopId },
        }));
      });
    syncReminders('weekly', reminders, []);
  });
  useEffect(() => {
    if (ready) sync();
  }, [alerts, exact, language, pushReady, ready, routes]);
}
