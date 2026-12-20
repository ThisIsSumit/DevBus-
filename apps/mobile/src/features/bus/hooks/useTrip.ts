import type { Route } from '@devbus/shared';
import { useMemo, useState } from 'react';

import { useLiveBusesWithProgress } from '@/features/tracking/hooks/useLiveBuses';
import { useRoutes } from '@/features/tracking/hooks/useTransit';

const NO_ROUTES: Route[] = [];

/** One live bus. Its route is looked up, because a link carries only the trip id. */
export function useTrip(tripId: string, enabled: boolean) {
  const { data: routes = NO_ROUTES, isPending, isLoadingError, refetch } = useRoutes();
  const [routeId, setRouteId] = useState<string>();
  // Every route until the bus is found, then only its own.
  const routeIds = useMemo(
    () => (routeId ? [routeId] : routes.map((route) => route.id)),
    [routeId, routes],
  );
  const { buses, loading, failed, retry } = useLiveBusesWithProgress(routeIds, enabled);

  const bus = buses.find(({ position }) => position.tripId === tripId);
  const route = routes.find(({ id }) => id === bus?.routeId);
  if (bus && bus.routeId !== routeId) setRouteId(bus.routeId);

  if (bus && route) return { state: 'live' as const, bus, route };
  if (isPending || loading) return { state: 'loading' as const };
  if (isLoadingError) return { state: 'failed' as const, retry: () => void refetch() };
  if (failed) return { state: 'failed' as const, retry };
  return { state: 'ended' as const };
}
