import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback } from 'react';

import { useOpenAsRoot } from '@/hooks/useOpenAsRoot';
import { useReturnToBus } from '@/hooks/useReturnToBus';

/**
 * Where consent leads: back to the bus when the rider was about to share it, back to the conductor
 * screen when it came from going on duty, else the map.
 */
export function useLeaveConsent() {
  const router = useRouter();
  const openAsRoot = useOpenAsRoot();
  const returnToBus = useReturnToBus();
  const { next } = useLocalSearchParams<{ next?: string }>();
  return useCallback(
    (agreed: boolean) => {
      if (next === 'conductor') router.dismissTo('/conductor');
      else if (returnToBus) returnToBus(agreed);
      else openAsRoot('/home');
    },
    [next, openAsRoot, returnToBus, router],
  );
}
