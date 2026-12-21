import { pushData } from '@devbus/shared';
import { clearLastNotificationResponse, useLastNotificationResponse } from 'expo-notifications';
import { usePathname, useRouter } from 'expo-router';
import { useEffect } from 'react';

import { askOnBus } from '@/features/sharing/onBus';
import { runningShare } from '@/features/sharing/share';
import { showOnMap } from '@/stores/mapSelection';

import { readReminder } from '../reminders';

/** Opens the screen a tapped notification is about. */
export function useNotificationTaps() {
  const router = useRouter();
  const pathname = usePathname();
  const response = useLastNotificationResponse();

  useEffect(() => {
    // The tap may have started the app. The splash screen first goes to its own next screen.
    if (!response || pathname === '/') return;
    clearLastNotificationResponse();
    const { data: content } = response.notification.request.content;

    // "Are you on this bus?": asked over the screen of the bus being shared.
    const pushed = pushData.safeParse(content).data;
    if (pushed?.kind === 'onBus') {
      const share = runningShare();
      if (share?.tripId !== pushed.tripId) return;
      if (pathname !== `/share/${share.busId}`) {
        router.push({ pathname: '/share/[tripId]', params: { tripId: share.busId } });
      }
      askOnBus(pushed.tripId);
      return;
    }

    const data = readReminder(content);
    if (!data) return;

    if (data.kind === 'weekly') {
      showOnMap({ stopId: data.stopId });
      router.dismissTo('/home');
    } else if (pathname !== `/bus/${data.tripId}`) {
      router.push({
        pathname: '/bus/[tripId]',
        params: { tripId: data.tripId, stop: data.stopId },
      });
    }
  }, [pathname, response, router]);
}
