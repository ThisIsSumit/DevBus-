import type { LiveBus, Route, ScheduledArrival } from '@devbus/shared';

import { isLowConfidence, listArrivals } from '../tracking/arrivals';

export type RouteSummary = {
  route: Route;
  /** Buses sharing their position now, in either direction. */
  live: number;
  /** The bus drawn on the line. place goes from 0 at the first town to 1 at the last. */
  bus?: { tripId: string; place: number };
  next?:
    | { kind: 'live'; time: number; lowConfidence: boolean }
    /**
     * atStart: it sets off from the stop the time is for. time has the usual delay in it,
     * timetableTime not.
     */
    | {
        kind: 'scheduled';
        time: number;
        timetableTime: number;
        usualDelayS: number | null;
        atStart: boolean;
      };
};

type SummaryOptions = {
  route: Route;
  /** Your stop if the route calls there: see `stopFor`. */
  stopId: string;
  buses: LiveBus[];
  scheduled: ScheduledArrival[];
  now: number;
};

/** What a route card shows. */
export function summarize({ route, stopId, buses, scheduled, now }: SummaryOptions): RouteSummary {
  const onRoute = buses.filter((bus) => bus.routeId === route.id);
  // One dot, and preferably a bus driving the way the card reads, from left to right.
  const drawn = onRoute.find(({ direction }) => direction === 'outbound') ?? onRoute[0];
  const { live, timetable } = listArrivals({
    stopId,
    routes: [route],
    buses: onRoute,
    scheduled,
    now,
  });
  const coming = live[0]?.bus;
  const planned = timetable.find(({ heading }) => heading.kind === 'to') ?? timetable[0];

  return {
    route,
    live: onRoute.length,
    bus: drawn && {
      tripId: drawn.position.tripId,
      place: Math.min(1, Math.max(0, drawn.position.distanceAlong / route.lengthM)),
    },
    next:
      live[0] && coming
        ? { kind: 'live', time: live[0].time, lowConfidence: isLowConfidence(coming) }
        : planned && {
            kind: 'scheduled',
            time: planned.time,
            timetableTime: planned.timetableTime ?? planned.time,
            usualDelayS: planned.usualDelayS ?? null,
            atStart: planned.heading.kind === 'to',
          },
  };
}

/** The stop a route's times are for: yours if it calls there, or else its first. */
export const stopFor = (route: Route, yourStopId: string) =>
  (route.stops.find(({ id }) => id === yourStopId) ?? route.stops[0])?.id ?? yourStopId;
