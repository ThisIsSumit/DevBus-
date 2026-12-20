import type { ScheduledArrival } from '@devbus/shared';
import { useQueries, useQuery } from '@tanstack/react-query';

import { routesQuery, scheduledArrivalsQuery } from '../queries';

export const useRoutes = () => useQuery(routesQuery);

export const useScheduledArrivals = (stopId: string) => useQuery(scheduledArrivalsQuery(stopId));

/** By stop id. A stop is missing until its timetable has loaded. */
export function useScheduledArrivalsAt(stopIds: string[]) {
  const results = useQueries({ queries: stopIds.map(scheduledArrivalsQuery) });
  const byStop: Record<string, ScheduledArrival[] | undefined> = {};
  stopIds.forEach((stopId, index) => {
    byStop[stopId] = results[index]?.data;
  });
  return byStop;
}
