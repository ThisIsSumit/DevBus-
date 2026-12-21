import { routeRoom, type LiveBus } from '@devbus/shared';
import {
  notifyManager,
  useQueries,
  useQueryClient,
  type UseQueryResult,
} from '@tanstack/react-query';
import { useEffect } from 'react';

import { liveService } from '../api';
import { applyEta, applyPosition, applyReport, applyStatus, keepNewer } from '../liveUpdates';

/** Events arrive in bursts, two for every bus. Shown together, they cost one redraw instead of many. */
const BURST_MS = 100;

const liveKey = (routeId: string) => ['liveBuses', routeId];

type Results = UseQueryResult<LiveBus[]>[];
type Change = (buses: LiveBus[]) => LiveBus[];

const allBuses = (results: Results) => results.flatMap((result) => result.data ?? []);

const withProgress = (results: Results) => ({
  buses: allBuses(results),
  loading: results.some(({ isPending, isFetching }) => isPending || isFetching),
  failed: results.some(({ isError }) => isError),
  retry: () => results.forEach((result) => void result.refetch()),
});

/**
 * The live buses of some routes, kept up to date by the server's events. Pass a list that keeps
 * its identity between renders. Turn it off while the screen is hidden, to save battery and data.
 */
export function useLiveBuses(routeIds: string[], enabled: boolean) {
  return useLiveQueries(routeIds, enabled, allBuses);
}

/** The same, for a screen that must know whether a missing bus is still loading. */
export function useLiveBusesWithProgress(routeIds: string[], enabled: boolean) {
  return useLiveQueries(routeIds, enabled, withProgress);
}

function useLiveQueries<Combined>(
  routeIds: string[],
  enabled: boolean,
  combine: (results: Results) => Combined,
) {
  const client = useQueryClient();

  useEffect(() => {
    if (!enabled) return;
    const waiting = new Map<string, Change[]>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const apply = () => {
      timer = undefined;
      notifyManager.batch(() => {
        for (const [routeId, changes] of waiting) {
          client.setQueryData<LiveBus[]>(
            liveKey(routeId),
            (buses) => buses && changes.reduce((current, change) => change(current), buses),
          );
        }
      });
      waiting.clear();
    };

    const leave = routeIds.map((routeId) => {
      const key = liveKey(routeId);
      const update = (change: Change) => {
        waiting.set(routeId, [...(waiting.get(routeId) ?? []), change]);
        timer ??= setTimeout(apply, BURST_MS);
      };

      return liveService.subscribe(routeRoom(routeId), {
        'bus.position': (position) => update((buses) => applyPosition(buses, position)),
        'bus.eta': (eta) => update((buses) => applyEta(buses, eta)),
        'trip.report': (report) => update((buses) => applyReport(buses, report)),
        'trip.status': (change) => {
          update((buses) => applyStatus(buses, change));
          if (change.routeId !== routeId) return;
          // A trip that has just gone live is not in the list yet, and an answer that is still on
          // its way may not know of this change.
          if (change.status === 'live' || client.isFetching({ queryKey: key }) > 0) {
            void client.invalidateQueries({ queryKey: key });
          }
        },
        missed: () => void client.invalidateQueries({ queryKey: key }),
      });
    });
    // Whatever was missed while hidden.
    routeIds.forEach((id) => void client.invalidateQueries({ queryKey: liveKey(id) }));
    return () => {
      clearTimeout(timer);
      leave.forEach((stop) => stop());
    };
  }, [client, enabled, routeIds]);

  return useQueries({
    queries: routeIds.map((routeId) => ({
      queryKey: liveKey(routeId),
      queryFn: async () =>
        keepNewer(await liveService.getLiveBuses(routeId), client.getQueryData(liveKey(routeId))),
      enabled,
    })),
    combine,
    // A hidden screen does not redraw for buses that another screen follows.
    subscribed: enabled,
  });
}
