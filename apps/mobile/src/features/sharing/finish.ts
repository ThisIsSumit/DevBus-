import type { Impact } from '@devbus/shared';

import type { Share } from './share';

/** After this long, an app that opens has better things to show than a trip that ended. */
export const FRESH_MS = 30 * 60_000;

/**
 * Whether the trip that ended gets its celebration on the Me tab. Real numbers only: not for a trip
 * the server did not count, as one too short, or one whose end has not reached it for want of a
 * network.
 */
export function celebrates(share: Share, impact: Impact | undefined, now: number) {
  if (!share.ended || now - share.ended.at > FRESH_MS) return false;
  return impact?.lastTrip?.tripId === share.tripId;
}
