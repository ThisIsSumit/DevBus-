import type { Route, ScheduledTrip } from '@devbus/shared';

import type { TransitService } from '../src/features/tracking/api/transitService';
import { formatClock } from '../src/lib/time';

export type Departure = Pick<ScheduledTrip, 'id' | 'direction' | 'departTime'>;

/** The next 24 hours of a route, read at the stop where each direction sets off. By time of day. */
export async function departuresOf(transit: TransitService, route: Route): Promise<Departure[]> {
  const from = async (stopId = '', direction: Departure['direction']) => {
    const arrivals = await transit.getScheduledArrivals(stopId);
    return arrivals
      .filter((arrival) => arrival.routeId === route.id && arrival.direction === direction)
      .map(({ scheduledTripId, time }) => ({
        id: scheduledTripId,
        direction,
        departTime: formatClock(Date.parse(time)),
      }));
  };
  const both = await Promise.all([
    from(route.stops[0]?.id, 'outbound'),
    from(route.stops.at(-1)?.id, 'inbound'),
  ]);
  return both.flat().sort((a, b) => a.departTime.localeCompare(b.departTime));
}
