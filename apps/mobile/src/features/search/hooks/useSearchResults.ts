import type { LiveBus, Position, Route, RouteStop } from '@devbus/shared';
import { useMemo } from 'react';

import { isLowConfidence, listArrivals } from '@/features/tracking/arrivals';
import { useLiveBuses } from '@/features/tracking/hooks/useLiveBuses';
import { useRoutes, useScheduledArrivalsAt } from '@/features/tracking/hooks/useTransit';
import { useNow } from '@/hooks/useNow';
import { distanceBetween } from '@/lib/geo';
import { YOUR_STOP_ID } from '@/stores/mapSelection';

import { search, uniqueStops, type Trip } from '../match';

const REFRESH_MS = 5000;
const HOUR_MS = 60 * 60_000;
const NEAREST = 5;
const NO_ROUTES: Route[] = [];

export type StopResult = {
  stop: RouteStop;
  /** Metres away, for "Stops near me". */
  distance?: number;
  /** Live buses on their way to this stop. */
  live: number;
  /** Buses in the next hour, live ones included. Missing until the timetable has loaded. */
  buses?: number;
};

export type TripResult = Trip & {
  /** Live buses driving in this direction. */
  live: number;
  /** The one to open: the next to reach you, or else the one that set off last. */
  bus?: LiveBus;
  next?:
    | { kind: 'live'; time: number; lowConfidence: boolean }
    /** atStart: this trip sets off from the stop the time is for. */
    /** time has the usual delay in it, timetableTime not. */
    | {
        kind: 'scheduled';
        time: number;
        timetableTime: number;
        usualDelayS: number | null;
        atStart: boolean;
      };
  /** The timetable has not loaded yet. */
  loading: boolean;
};

/** Stops and routes matching the text, or the stops nearest to a position. */
export function useSearchResults(text: string, position: Position | undefined, enabled: boolean) {
  const { data: routes = NO_ROUTES } = useRoutes();
  const routeIds = useMemo(() => routes.map((route) => route.id), [routes]);
  const buses = useLiveBuses(routeIds, enabled);
  const now = useNow(REFRESH_MS);

  const found = useMemo(() => {
    if (!position) return search(text, routes);
    const stops = uniqueStops(routes)
      .sort((a, b) => distanceBetween(position, a) - distanceBetween(position, b))
      .slice(0, NEAREST);
    return { stops, trips: [] };
  }, [position, routes, text]);

  const stopIds = useMemo(
    () => [...new Set([...found.stops.map(({ id }) => id), ...found.trips.map(referenceStop)])],
    [found],
  );
  const scheduled = useScheduledArrivalsAt(stopIds);

  const arrivalsAt = (stopId: string) =>
    listArrivals({ stopId, routes, buses, scheduled: scheduled[stopId] ?? [], now });

  return {
    now,
    stops: found.stops.map((stop): StopResult => {
      const { live, timetable } = arrivalsAt(stop.id);
      const soon = [...live, ...timetable].filter(({ time }) => time - now < HOUR_MS);
      return {
        stop,
        distance: position && distanceBetween(position, stop),
        live: live.length,
        buses: scheduled[stop.id] && soon.length,
      };
    }),
    trips: found.trips.map((trip): TripResult => {
      const stopId = referenceStop(trip);
      const { live, timetable } = arrivalsAt(stopId);
      const driving = buses
        .filter((bus) => bus.routeId === trip.route.id && bus.direction === trip.direction)
        .sort((a, b) => startOf(b) - startOf(a));
      const coming = stopId === YOUR_STOP_ID ? live.find(isOn(trip)) : undefined;
      const planned = timetable.find(isOn(trip));
      return {
        ...trip,
        live: driving.length,
        bus: coming?.bus ?? driving[0],
        loading: !scheduled[stopId],
        next: coming?.bus
          ? { kind: 'live', time: coming.time, lowConfidence: isLowConfidence(coming.bus) }
          : planned && {
              kind: 'scheduled',
              time: planned.time,
              timetableTime: planned.timetableTime ?? planned.time,
              usualDelayS: planned.usualDelayS ?? null,
              atStart: startsAt(trip, stopId),
            },
      };
    }),
  };
}

const isOn =
  ({ route, direction }: Trip) =>
  (arrival: { route: Route; direction: string }) =>
    arrival.route.id === route.id && arrival.direction === direction;

const firstStop = ({ route, direction }: Trip) =>
  route.stops.at(direction === 'outbound' ? 0 : -1)?.id ?? '';

const startsAt = (trip: Trip, stopId: string) => firstStop(trip) === stopId;

/** The stop a trip's times are for: yours if it calls there, or else where it sets off. */
const referenceStop = (trip: Trip) =>
  trip.route.stops.some(({ id }) => id === YOUR_STOP_ID) ? YOUR_STOP_ID : firstStop(trip);

const startOf = (bus: LiveBus) => Math.min(...Object.values(bus.passedAt).map(Date.parse));
