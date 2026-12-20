import type { RepeatingAlert, Route, ScheduledArrival } from '@devbus/shared';
import { useMemo } from 'react';

import { headingAt, listArrivals, type Heading } from '@/features/tracking/arrivals';
import { useLiveBuses } from '@/features/tracking/hooks/useLiveBuses';
import { useRoutes } from '@/features/tracking/hooks/useTransit';
import { useNow } from '@/hooks/useNow';
import { YOUR_STOP_ID } from '@/stores/mapSelection';

import { nextTime } from '../repeating';
import { ALERT_MINUTES, buzzTime, type SavedAlert } from '../savedAlert';
import { useAllTripAlerts } from '../tripAlerts';

import { useRepeatingAlerts } from './useRepeatingAlerts';

const REFRESH_MS = 5000;
const MINUTE = 60_000;
const NO_ROUTES: Route[] = [];
const NO_TRIPS: ScheduledArrival[] = [];

/** When to buzz, and when the bus comes. In milliseconds since 1970. */
type Times = { buzzAt: number; busAt: number };
export type UpcomingTrip = Times & { kind: 'trip'; alert: SavedAlert; heading: Heading };
export type UpcomingAlert = UpcomingTrip | (Times & { kind: 'repeating'; alert: RepeatingAlert });

const soonest = (a: Times, b: Times) => a.buzzAt - b.buzzAt;

/** Everything on the Alerts tab. */
export function useAlerts(enabled: boolean) {
  const { data: routes = NO_ROUTES } = useRoutes();
  const routeIds = useMemo(() => routes.map(({ id }) => id), [routes]);
  const buses = useLiveBuses(routeIds, enabled);
  const tripAlerts = useAllTripAlerts().filter(({ firedAt }) => firedAt === null);
  const { alerts: repeating, setEnabled } = useRepeatingAlerts();
  const now = useNow(REFRESH_MS);

  const trips = tripAlerts
    .flatMap((alert): UpcomingTrip[] => {
      const bus = buses.find(({ position }) => position.tripId === alert.tripId);
      const route = routes.find(({ id }) => id === alert.routeId);
      const eta = bus?.etas[alert.stopId];
      if (!bus || !route || !eta) return [];
      const busAt = Date.parse(eta);
      const heading = headingAt(route, bus.direction, alert.stopId);
      return [{ kind: 'trip', alert, heading, busAt, buzzAt: buzzTime(alert, busAt) }];
    })
    .sort(soonest);

  const weekly = repeating.flatMap((alert): UpcomingAlert[] => {
    const times = alert.enabled ? nextTime(alert, now) : undefined;
    return times ? [{ kind: 'repeating', alert, ...times }] : [];
  });
  const next = [...trips, ...weekly].sort(soonest)[0];

  const { live } = listArrivals({
    stopId: YOUR_STOP_ID,
    routes,
    buses,
    scheduled: NO_TRIPS,
    now,
  });

  return {
    now,
    routes,
    next,
    /** For single buses, apart from the one on the card. */
    otherTrips: trips.filter((trip) => trip !== next),
    repeating,
    setEnabled,
    tellsIfLate: [...tripAlerts, ...repeating.filter((alert) => alert.enabled)].some(
      ({ tellIfLate }) => tellIfLate,
    ),
    /** Live buses on their way to your stop, soonest first. */
    live,
    /** What "New alert" is for: the next of them that has no alert and leaves time for one. */
    candidate: live.find(
      ({ key, time }) =>
        time - now > ALERT_MINUTES[0] * MINUTE && !tripAlerts.some(({ tripId }) => tripId === key),
    ),
  };
}
