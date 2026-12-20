import type { ScheduledArrival } from '@devbus/shared';
import { useQueries, useQuery } from '@tanstack/react-query';

import { transitService } from '../api';

const TEN_MINUTES = 10 * 60_000;

export function useRoutes() {
  return useQuery({
    queryKey: ['routes'],
    queryFn: () => transitService.getRoutes(),
    staleTime: Infinity,
  });
}

const scheduledArrivals = (stopId: string) => ({
  queryKey: ['scheduledArrivals', stopId],
  queryFn: () => transitService.getScheduledArrivals(stopId),
  staleTime: TEN_MINUTES,
  refetchInterval: TEN_MINUTES,
});

export function useScheduledArrivals(stopId: string) {
  return useQuery(scheduledArrivals(stopId));
}

/** By stop id. A stop is missing until its timetable has loaded. */
export function useScheduledArrivalsAt(stopIds: string[]) {
  const results = useQueries({ queries: stopIds.map(scheduledArrivals) });
  const byStop: Record<string, ScheduledArrival[] | undefined> = {};
  stopIds.forEach((stopId, index) => {
    byStop[stopId] = results[index]?.data;
  });
  return byStop;
}
