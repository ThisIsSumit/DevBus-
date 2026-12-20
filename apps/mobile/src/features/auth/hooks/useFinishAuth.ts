import { useCallback } from 'react';

import { useOpenAsRoot } from '@/hooks/useOpenAsRoot';
import { useReturnToBus } from '@/hooks/useReturnToBus';
import { hasConsent } from '@/lib/consent';

/**
 * Leaves sign-in: back to the bus the rider wanted to share, which a guest cannot. Otherwise to the
 * location promises, or straight home once they are accepted.
 */
export function useFinishAuth() {
  const open = useOpenAsRoot();
  const returnToBus = useReturnToBus();
  return useCallback(
    (signedIn: boolean) =>
      returnToBus ? returnToBus(signedIn) : open(hasConsent() ? '/home' : '/consent'),
    [open, returnToBus],
  );
}
