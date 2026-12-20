import { useEffect } from 'react';

import { useTrip } from '@/features/bus/hooks/useTrip';

import { useFinishSharing } from '../hooks/useFinishSharing';
import { dropProgress, STOP_WITHIN_M } from '../progress';
import { useShare, type Share } from '../sharing';

/** Keeps the promise that sharing stops at your stop, whatever screen is open. */
export function SharingCenter() {
  const share = useShare();
  return share && !share.ended ? <DropWatcher {...share} /> : null;
}

function DropWatcher({ tripId, dropStopId }: Share) {
  const trip = useTrip(tripId, true);
  const finish = useFinishSharing();
  const over =
    trip.state === 'ended' ||
    (trip.state === 'live' && dropProgress(trip.route, trip.bus, dropStopId).left <= STOP_WITHIN_M);

  useEffect(() => {
    if (over) void finish();
  }, [finish, over]);

  return null;
}
