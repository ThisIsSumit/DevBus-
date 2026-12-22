import type { LiveBus, Route, ScheduledArrival } from '@devbus/shared';
import { useMemo } from 'react';

import { isLowConfidence, nextArrivals } from '@/features/tracking/arrivals';
import { useLiveBuses } from '@/features/tracking/hooks/useLiveBuses';
import { useRoutes, useScheduledArrivals } from '@/features/tracking/hooks/useTransit';
import { useNow } from '@/hooks/useNow';
import { YOUR_STOP_ID } from '@/stores/mapSelection';

import type { LineStyle } from '../components/LiveMap';

const REFRESH_MS = 5000;
const NO_ROUTES: Route[] = [];
const NO_TRIPS: ScheduledArrival[] = [];

/** Everything Home shows for one stop. `routeId` narrows it to one route. */
export function useHomeData(stopId: string, routeId: string | undefined, enabled: boolean) {
  const { data: allRoutes = NO_ROUTES, isPending, isLoadingError, refetch } = useRoutes();
  const { data: scheduled = NO_TRIPS } = useScheduledArrivals(stopId);
  const now = useNow(REFRESH_MS);

  const routes = useMemo(() => routesThrough(allRoutes, stopId), [allRoutes, stopId]);
  const routeIds = useMemo(() => routes.map((route) => route.id), [routes]);
  const liveBuses = useLiveBuses(routeIds, enabled);

  const visible = routeId ? routes.filter((route) => route.id === routeId) : routes;
  return {
    now,
    /** Neither on the phone nor fetched yet. */
    loading: isPending,
    /** Nothing on the phone, and the server did not answer. */
    failed: isLoadingError,
    retry: () => void refetch(),
    stop: stopOf(routes, stopId),
    yourStop: stopOf(allRoutes, YOUR_STOP_ID),
    yourRoutes: routesThrough(allRoutes, YOUR_STOP_ID),
    arrivals: nextArrivals({ stopId, routes, buses: liveBuses, scheduled, now, routeId }),
    lines: visible.map((route) => ({ route, line: lineFor(route, liveBuses, stopId) })),
    buses: visible.flatMap((route) =>
      liveBuses.filter((bus) => bus.routeId === route.id).map((bus) => ({ bus, route })),
    ),
  };
}

const routesThrough = (routes: Route[], stopId: string) =>
  routes.filter((route) => route.stops.some(({ id }) => id === stopId));

const stopOf = (routes: Route[], stopId: string) =>
  routes.flatMap(({ stops }) => stops).find(({ id }) => id === stopId);

/** Coloured when a live bus is on its way here, dotted when none of them is certain. */
function lineFor(route: Route, buses: LiveBus[], stopId: string): LineStyle {
  const coming = buses.filter((bus) => bus.routeId === route.id && bus.etas[stopId]);
  if (coming.length === 0) return 'none';
  return coming.every(isLowConfidence) ? 'dotted' : 'solid';
}
