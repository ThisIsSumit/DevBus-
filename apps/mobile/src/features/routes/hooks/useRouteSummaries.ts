import type { Route } from '@devbus/shared';
import { useMemo } from 'react';

import { useLiveBuses } from '@/features/tracking/hooks/useLiveBuses';
import { useRoutes, useScheduledArrivalsAt } from '@/features/tracking/hooks/useTransit';
import { useNow } from '@/hooks/useNow';
import { YOUR_STOP_ID } from '@/stores/mapSelection';

import { stopFor, summarize } from '../summary';

const REFRESH_MS = 5000;
const NO_ROUTES: Route[] = [];

export function useRouteSummaries(enabled: boolean) {
  const { data: routes = NO_ROUTES, isPending, isLoadingError, refetch } = useRoutes();
  const routeIds = useMemo(() => routes.map(({ id }) => id), [routes]);
  const stopIds = useMemo(
    () => [...new Set(routes.map((route) => stopFor(route, YOUR_STOP_ID)))],
    [routes],
  );
  const buses = useLiveBuses(routeIds, enabled);
  const scheduled = useScheduledArrivalsAt(stopIds);
  const now = useNow(REFRESH_MS);

  return {
    now,
    // Routes saved on the phone still show when a newer list could not be fetched.
    failed: isLoadingError,
    /** Nothing to show yet: neither saved on the phone nor fetched. */
    loading: isPending,
    retry: () => void refetch(),
    summaries: routes.map((route) => {
      const stopId = stopFor(route, YOUR_STOP_ID);
      return summarize({ route, stopId, buses, scheduled: scheduled[stopId] ?? [], now });
    }),
  };
}
