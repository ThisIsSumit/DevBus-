import type { LiveBus, Route } from '@devbus/shared';

/** Sharing ends this close to the drop stop (docs/architecture.md). */
export const STOP_WITHIN_M = 150;

/** How far the bus has come from its first stop towards yours. */
export function dropProgress(route: Route, bus: LiveBus, dropStopId: string) {
  const outbound = bus.direction === 'outbound';
  const origin = route.stops.at(outbound ? 0 : -1)?.distanceAlongM ?? 0;
  const drop = route.stops.find(({ id }) => id === dropStopId)?.distanceAlongM ?? origin;
  const total = Math.abs(drop - origin);
  const done = Math.abs(bus.position.distanceAlong - origin);
  return {
    /** 0 to 1 */
    part: total > 0 ? Math.min(1, done / total) : 1,
    /** Metres. Below zero once past the stop. */
    left: total - done,
  };
}

/** "21", and "3.4" under 10 km. */
export function formatKm(metres: number) {
  const km = Math.max(0, metres) / 1000;
  return km < 9.95 ? km.toFixed(1) : String(Math.round(km));
}
