import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo } from 'react';

/**
 * For a screen that came between the rider and sharing a bus: goes back to that bus, and on to
 * sharing it. Missing when the screen was opened for another reason.
 */
export function useReturnToBus() {
  const router = useRouter();
  const { tripId, stop } = useLocalSearchParams<{ tripId?: string; stop?: string }>();
  return useMemo(() => {
    if (!tripId) return undefined;
    const params = { tripId, stop };
    return (share: boolean) => {
      router.dismissTo({ pathname: '/bus/[tripId]', params });
      if (share) router.push({ pathname: '/share/[tripId]', params });
    };
  }, [router, stop, tripId]);
}
