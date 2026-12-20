import type { JoinBody } from '@devbus/shared';

import { notBuilt } from '../../errors';

/** Starts sharing on a trip. */
export async function joinTrip(_userId: string, _body: JoinBody) {
  return notBuilt();
}

/** Ends sharing. */
export async function leaveTrip(_userId: string, _tripId: string) {
  return notBuilt();
}

/** Trips shared, people helped, streak. */
export async function getImpact(_userId: string) {
  return notBuilt();
}
