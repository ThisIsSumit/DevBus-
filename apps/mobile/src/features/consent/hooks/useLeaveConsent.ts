import { useCallback } from 'react';

import { useOpenAsRoot } from '@/hooks/useOpenAsRoot';
import { useReturnToBus } from '@/hooks/useReturnToBus';

/** Where consent leads: the map, or back to the bus when the rider was about to share it. */
export function useLeaveConsent() {
  const openAsRoot = useOpenAsRoot();
  const returnToBus = useReturnToBus();
  return useCallback(
    (agreed: boolean) => (returnToBus ? returnToBus(agreed) : openAsRoot('/home')),
    [openAsRoot, returnToBus],
  );
}
