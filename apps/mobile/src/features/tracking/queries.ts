import { queryOptions } from '@tanstack/react-query';

import { keepOnPhone } from '@/lib/queryClient';

import { transitService } from './api/transitService';

const TEN_MINUTES = 10 * 60_000;
const HOUR = 60 * 60_000;
/** Without routes every screen is empty, so keep trying until the network is back. */
const TRY_AGAIN_MS = 10_000;

export const routesQuery = queryOptions({
  queryKey: ['routes'],
  queryFn: () => transitService.getRoutes(),
  persister: keepOnPhone,
  staleTime: HOUR,
  refetchInterval: ({ state }) => (state.status === 'error' ? TRY_AGAIN_MS : false),
});

export const scheduledArrivalsQuery = (stopId: string) =>
  queryOptions({
    queryKey: ['scheduledArrivals', stopId],
    queryFn: () => transitService.getScheduledArrivals(stopId),
    persister: keepOnPhone,
    staleTime: TEN_MINUTES,
    refetchInterval: TEN_MINUTES,
  });
