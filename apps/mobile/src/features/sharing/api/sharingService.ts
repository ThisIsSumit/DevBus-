import {
  joinedTrip,
  type JoinBody,
  type LocationBatch,
  type LocationPoint,
  type OnBusAnswer,
  type RiderMode,
} from '@devbus/shared';
import { z } from 'zod';

import { signedInApi } from '../../../lib/api';

/** Being the bus. Only for signed-in riders. */
export const sharingService = {
  /**
   * A live trip, or the one that drives a departure of the timetable now. Joining another one leaves
   * the first.
   */
  async join(trip: { tripId: string } | { scheduledTripId: string }, mode: RiderMode = 'rider') {
    const body: JoinBody = { ...trip, mode };
    return (await signedInApi('/v1/trips/join', joinedTrip, { body })).tripId;
  },

  async sendPoints(tripId: string, points: LocationPoint[]) {
    const body: LocationBatch = { points };
    await signedInApi(`/v1/trips/${tripId}/points`, z.void(), { body });
  },

  async leave(tripId: string) {
    await signedInApi(`/v1/trips/${tripId}/leave`, z.void(), { method: 'POST' });
  },

  /** The answer to "Are you on this bus?". */
  async answerOnBus(tripId: string, onBus: boolean) {
    const body: OnBusAnswer = { onBus };
    await signedInApi(`/v1/trips/${tripId}/on-bus`, z.void(), { body });
  },
};
