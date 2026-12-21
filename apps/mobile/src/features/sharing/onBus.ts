import { create } from 'zustand';

import { sharingService } from './api/sharingService';
import { runningShare } from './share';
import { endSharing } from './sharing';

/** The trip the server asked about: "Are you on this bus?". */
export const useOnBusQuestion = create<{ tripId?: string }>(() => ({}));

/**
 * The server found the rider's phone far from where the others put the bus. Asked only while the
 * rider still shares that trip.
 */
export function askOnBus(tripId: string) {
  if (runningShare()?.tripId === tripId) useOnBusQuestion.setState({ tripId });
}

/** Not on it: sharing that bus ends, whether or not the server heard the answer. */
export async function answerOnBus(onBus: boolean) {
  const { tripId } = useOnBusQuestion.getState();
  useOnBusQuestion.setState({ tripId: undefined });
  if (!tripId) return;
  const told = sharingService.answerOnBus(tripId, onBus).catch(() => undefined);
  if (!onBus && runningShare()?.tripId === tripId) await endSharing('rider');
  await told;
}
