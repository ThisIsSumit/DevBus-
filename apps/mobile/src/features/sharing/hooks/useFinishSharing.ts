import type { Impact } from '@devbus/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useCallback } from 'react';

import { IMPACT_KEY } from '@/features/impact/hooks/useImpact';
import { haptics } from '@/lib/haptics';

import { celebrates } from '../finish';
import { outbox } from '../outbox';
import { changeShare, getShare } from '../share';

/** Celebrates a trip that has ended on the Me tab. */
export function useFinishSharing() {
  const router = useRouter();
  const client = useQueryClient();
  return useCallback(async () => {
    const share = getShare();
    if (!share?.ended || share.seen) return;
    changeShare({ seen: true });
    // The server counts the trip once it knows the rider left: then the numbers are the new ones.
    await outbox().sender.flush(true);
    await client.refetchQueries({ queryKey: IMPACT_KEY });
    if (!celebrates(share, client.getQueryData<Impact>(IMPACT_KEY), Date.now())) return;
    haptics.success();
    router.dismissTo({ pathname: '/impact', params: { finished: String(Date.now()) } });
  }, [client, router]);
}
