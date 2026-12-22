import { usePathname } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { useAppActive } from '@/hooks/useAppActive';
import { useConnectivity } from '@/lib/connectivity';
import { useLanguage } from '@/i18n';

import { refreshAccess, useAlertAccess } from '../access';
import { useCurrentArrival } from '../arrival';
import { useNotificationTaps } from '../hooks/useNotificationTaps';
import { useTripReminders } from '../hooks/useTripReminders';
import { useWeeklyReminders } from '../hooks/useWeeklyReminders';
import { nameChannels } from '../notifications';
import { registerPush } from '../push';
import { uploadWaiting } from '../tripAlerts';

import { AccessDialog } from './AccessDialog';
import { ArrivalAlert } from './ArrivalAlert';

/**
 * Sits above every screen. While the app is open it lets alerts go off itself; for when it is
 * closed, it keeps the phone's own alarms up to date.
 */
export function AlertCenter() {
  const { t } = useTranslation();
  const arrival = useCurrentArrival();
  const active = useAppActive();
  // Nothing goes off over the splash screen, which is about to open the next one.
  const started = usePathname() !== '/';

  useTripReminders(active && started && !arrival);
  useWeeklyReminders();
  useNotificationTaps();

  const arrivals = t('notify.arrivals');
  const late = t('notify.lateChannel');
  const shown = t('notify.shownChannel');
  const sharing = t('notify.sharingChannel');
  useEffect(() => {
    nameChannels({ arrivals, late, shown, sharing }).catch(() => undefined);
  }, [arrivals, late, shown, sharing]);

  // The rider may have been in the phone's settings.
  useEffect(() => {
    if (active) refreshAccess().catch(() => undefined);
  }, [active]);

  // The server needs the phone's push token, and the language for the words of each push.
  const language = useLanguage();
  const notifications = useAlertAccess((access) => access.notifications);
  // Also once the network is back: alerts set or removed without it.
  const online = useConnectivity(({ online: reached }) => reached);
  useEffect(() => {
    if (!active || !online) return;
    uploadWaiting();
    if (notifications) void registerPush(language);
  }, [active, language, notifications, online]);

  return (
    <>
      {arrival ? <ArrivalAlert key={arrival.tripId} {...arrival} /> : null}
      <AccessDialog />
    </>
  );
}
