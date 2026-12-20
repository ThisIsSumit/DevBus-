import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useCallback } from 'react';

import { IMPACT_KEY } from '@/features/impact/hooks/useImpact';
import { haptics } from '@/lib/haptics';

import { sharingService } from '../api';
import { markEnded } from '../sharing';

/** Ends sharing and celebrates it on the Me tab. */
export function useFinishSharing() {
  const router = useRouter();
  const client = useQueryClient();
  return useCallback(async () => {
    if (!markEnded()) return;
    haptics.success();
    await sharingService.stop().catch(() => undefined);
    // So the numbers are already the new ones when the tab opens.
    await client.refetchQueries({ queryKey: IMPACT_KEY });
    router.dismissTo({ pathname: '/impact', params: { finished: String(Date.now()) } });
  }, [client, router]);
}
