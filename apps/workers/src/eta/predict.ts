import { rideMs } from '@devbus/shared';

import type { Sign } from '../location/riders';

/** A stop, in metres from the start of the route's shape. */
export type RouteStop = { stopId: string; along: number };
type Place = { at: number; along: number };

/**
 * When the bus reaches each stop ahead, by stop id: the way left at the usual speed of the hills, as
 * in the timetable. The ETA worker will replace it with the bus's own speed and learned times.
 */
export function predict(stops: RouteStop[], bus: Place, sign: Sign) {
  return times(
    stops.flatMap(({ stopId, along }) => {
      const left = (along - bus.along) * sign;
      return left > 0 ? [[stopId, bus.at + rideMs(left)]] : [];
    }),
  );
}

/** When it went by the stops between two of its places. */
export function passedBetween(stops: RouteStop[], before: Place, now: Place, sign: Sign) {
  const driven = (now.along - before.along) * sign;
  return times(
    stops.flatMap(({ stopId, along }) => {
      const way = (along - before.along) * sign;
      if (way <= 0 || way > driven) return [];
      return [[stopId, before.at + ((now.at - before.at) * way) / driven]];
    }),
  );
}

const times = (entries: [stopId: string, time: number][]) =>
  Object.fromEntries(entries.map(([stopId, time]) => [stopId, new Date(time).toISOString()]));
