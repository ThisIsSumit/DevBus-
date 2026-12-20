import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback } from 'react';

import { useOpenAsRoot } from '@/hooks/useOpenAsRoot';

/** Where consent leads: the map, or back to the bus when the rider was about to share it. */
export function useLeaveConsent() {
  const router = useRouter();
  const openAsRoot = useOpenAsRoot();
  const { tripId, stop } = useLocalSearchParams<{ tripId?: string; stop?: string }>();

  return useCallback(
    (agreed: boolean) => {
      if (!tripId) return openAsRoot('/home');
      const params = { tripId, stop };
      router.dismissTo({ pathname: '/bus/[tripId]', params });
      if (agreed) router.push({ pathname: '/share/[tripId]', params });
    },
    [openAsRoot, router, stop, tripId],
  );
}
