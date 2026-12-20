import type { LocationBatch } from '@devbus/shared';

import { notBuilt } from '../../errors';

/** Checks the rider is on the trip, then adds each point to the Redis Stream `points`. */
export async function addPoints(_userId: string, _tripId: string, _batch: LocationBatch) {
  return notBuilt();
}
