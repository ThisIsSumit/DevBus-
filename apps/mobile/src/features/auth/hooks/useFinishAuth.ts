import { useCallback } from 'react';

import { useOpenAsRoot } from '@/hooks/useOpenAsRoot';
import { hasConsent } from '@/lib/consent';

/** Leaves sign-in: first to the location promises, or straight home once they are accepted. */
export function useFinishAuth() {
  const open = useOpenAsRoot();
  return useCallback(() => open(hasConsent() ? '/home' : '/consent'), [open]);
}
