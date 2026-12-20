import { clearLastNotificationResponse, useLastNotificationResponse } from 'expo-notifications';
import { usePathname, useRouter } from 'expo-router';
import { useEffect } from 'react';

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
    const data = readReminder(response.notification.request.content.data);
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
