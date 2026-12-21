import { AGREED_FOR_MS, OFF_BUS_FOR_MS, OFF_BUS_M } from '@devbus/shared';

import { placeAt, SHARING_MS, type Bus } from './merge';
import type { Rider, Sign } from './riders';

/** What the worker notices about a rider of a trip, beside where they are. Kept with the trip. */
export type Watch = {
  /** Sent a point from a mock-location app: untrusted for the rest of the trip. */
  mocked?: boolean;
  /** Since when they are further than OFF_BUS_M from the bus. */
  awaySince?: number;
  /** Asked "Are you on this bus?" on this trip. Once is enough. */
  flagged?: boolean;
  /** The first and last time they were with the bus, together with another rider. */
  agreedFrom?: number;
  agreedTo?: number;
};

/**
 * After each new place of the bus: which riders have now been away from it for too long, and who
 * agrees with others. Changes `watch`. A rider alone is where the bus is, so is never away.
 */
export function watchRiders(
  watch: Record<string, Watch>,
  riders: Record<string, Rider>,
  bus: Bus,
  road: { sign: Sign; lengthM: number },
): string[] {
  const away: string[] = [];
  for (const [userId, rider] of Object.entries(riders)) {
    // Only a recent place says where the rider is now.
    if (bus.at - rider.at > SHARING_MS) continue;
    const seen = (watch[userId] ??= {});
    if (Math.abs(placeAt(rider, bus.at, road) - bus.along) <= OFF_BUS_M) {
      delete seen.awaySince;
      if (bus.sharers >= 2 && !seen.mocked) {
        seen.agreedFrom ??= bus.at;
        seen.agreedTo = bus.at;
      }
      continue;
    }
    seen.awaySince ??= bus.at;
    if (!seen.flagged && bus.at - seen.awaySince > OFF_BUS_FOR_MS) {
      seen.flagged = true;
      away.push(userId);
    }
  }
  return away;
}

/** Rode with others for long enough, and was never doubted: their trust rises when the trip ends. */
export const agreed = (seen: Watch) =>
  !seen.flagged &&
  !seen.mocked &&
  seen.agreedFrom !== undefined &&
  (seen.agreedTo ?? 0) - seen.agreedFrom >= AGREED_FOR_MS;
