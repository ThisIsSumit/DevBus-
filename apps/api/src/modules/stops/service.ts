import type { NearbyQuery } from '@devbus/shared';

import { notBuilt } from '../../errors';

/** Stops within 2 km. */
export async function findNearby(_near: NearbyQuery) {
  return notBuilt();
}

/** Next buses at a stop, live or scheduled. */
export async function getArrivals(_stopId: string) {
  return notBuilt();
}
