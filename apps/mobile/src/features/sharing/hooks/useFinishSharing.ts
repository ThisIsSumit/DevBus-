import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useCallback } from 'react';

import { IMPACT_KEY } from '@/features/impact/hooks/useImpact';
import { haptics } from '@/lib/haptics';
import { addTrip } from '@/mocks/mockImpactService';

import { changeShare, getShare } from '../share';

/** After this long, an app that opens has better things to show than a trip that ended. */
const FRESH_MS = 30 * 60_000;

/** Celebrates a trip that has ended on the Me tab. */
export function useFinishSharing() {
  const router = useRouter();
  const client = useQueryClient();
  return useCallback(async () => {
    const share = getShare();
    if (!share?.ended || share.seen) return;
    changeShare({ seen: true });
    // The server will count the trip by itself, and the people it helped, once GET /me/impact is built.
    addTrip({ routeId: share.routeId, direction: share.direction, peopleHelped: 0 });
    // So the numbers are already the new ones when the tab opens.
    await client.refetchQueries({ queryKey: IMPACT_KEY });
    if (Date.now() - share.ended.at > FRESH_MS) return;
    haptics.success();
    router.dismissTo({ pathname: '/impact', params: { finished: String(Date.now()) } });
  }, [client, router]);
}
