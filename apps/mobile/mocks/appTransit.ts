import type { TransitService } from '../src/features/tracking/api/transitService';
import { routesQuery, scheduledArrivalsQuery } from '../src/features/tracking/queries';
import { queryClient } from '../src/lib/queryClient';

/** What the app already has from the API, so the mocks that are left drive on its real routes. */
export const appTransit: TransitService = {
  getRoutes: () => queryClient.ensureQueryData(routesQuery),
  getScheduledArrivals: async (stopId) =>
    (await queryClient.ensureQueryData(scheduledArrivalsQuery(stopId))).arrivals,
};
