import { create } from 'zustand';

import { haptics } from '@/lib/haptics';

import { sharingService } from './api';

export type Share = {
  tripId: string;
  /** Sharing stops by itself here. */
  dropStopId: string;
  /** Milliseconds since 1970. */
  startedAt: number;
  paused: boolean;
  /** Kept after the end, so the screen does not change while it slides away. */
  ended: boolean;
};

const useSharing = create<{ share: Share | undefined }>(() => ({ share: undefined }));

/** The trip being shared now, or the last one. It goes on while other screens are open. */
export const useShare = () => useSharing(({ share }) => share);

export function startSharing(tripId: string, dropStopId: string) {
  haptics.shareStart();
  sharingService.start(tripId, dropStopId);
  useSharing.setState({
    share: { tripId, dropStopId, startedAt: Date.now(), paused: false, ended: false },
  });
}

export function pauseSharing(paused: boolean) {
  haptics.selection();
  sharingService.setPaused(paused);
  change({ paused });
}

/** False when it had already ended: the button and the drop stop can come together. */
export function markEnded() {
  const { share } = useSharing.getState();
  if (!share || share.ended) return false;
  change({ ended: true });
  return true;
}

const change = (part: Partial<Share>) =>
  useSharing.setState(({ share }) => ({ share: share && { ...share, ...part } }));
