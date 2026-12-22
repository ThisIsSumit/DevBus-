import { timetableAtStop, type ScheduledArrival } from '@devbus/shared';
import { queryOptions } from '@tanstack/react-query';

import { isNetworkError, isOnline } from '../../lib/connectivity';
import { transitStore } from '../offline';
import { getTimetable } from '../offline/api/timetableService';

import { transitService } from './api/transitService';

const MINUTE = 60_000;
const TEN_MINUTES = 10 * MINUTE;
const HOUR = 60 * MINUTE;

/**
 * Routes with their stops. They show at once from the copy on the phone, which each answer of the
 * server replaces. Without a network the copy stays, and the query waits for the network.
 */
export const routesQuery = queryOptions({
  queryKey: ['routes'],
  queryFn: async () => {
    const routes = await transitService.getRoutes();
    transitStore().saveRoutes(routes, Date.now());
    return routes;
  },
  initialData: () => {
    const kept = transitStore().routes();
    return kept.length > 0 ? kept : undefined;
  },
  initialDataUpdatedAt: () => transitStore().savedAt('routes'),
  staleTime: HOUR,
});

/** The timetable's buses at a stop, and whether the phone worked them out by itself. */
type Scheduled = { arrivals: ScheduledArrival[]; fromPhone: boolean };

/** From the routes and timetable on the phone: every bus of the timetable, shared or not. */
function onPhone(stopId: string): Scheduled {
  const store = transitStore();
  return {
    arrivals: timetableAtStop(stopId, store.routes(), store.departuresAt(stopId), Date.now()),
    fromPhone: true,
  };
}

/**
 * The runs of the timetable that nobody shares, from the server. Without a network the phone works
 * them out from the timetable it keeps, once a minute, and asks the server again once it is back.
 */
export const scheduledArrivalsQuery = (stopId: string) =>
  queryOptions({
    queryKey: ['scheduledArrivals', stopId],
    queryFn: async (): Promise<Scheduled> => {
      if (!isOnline()) return onPhone(stopId);
      try {
        return { arrivals: await transitService.getScheduledArrivals(stopId), fromPhone: false };
      } catch (error) {
        if (isNetworkError(error)) return onPhone(stopId);
        throw error;
      }
    },
    // Shown at once, then asked of the server. Before the first timetable it is still loading.
    initialData: () => (transitStore().savedAt('timetable') ? onPhone(stopId) : undefined),
    initialDataUpdatedAt: 0,
    select: ({ arrivals }) => arrivals,
    // Runs by itself offline, as it needs no network.
    networkMode: 'always',
    staleTime: ({ state }) => (state.data?.fromPhone ? 0 : TEN_MINUTES),
    refetchInterval: ({ state }) => (state.data?.fromPhone ? MINUTE : TEN_MINUTES),
  });

/** Every departure, kept on the phone. Asked again each hour while the app is open. */
export const timetableQuery = queryOptions({
  queryKey: ['timetable'],
  queryFn: async () => {
    const departures = await getTimetable();
    transitStore().saveTimetable(departures, Date.now());
    return departures;
  },
  staleTime: HOUR,
  refetchInterval: HOUR,
});
