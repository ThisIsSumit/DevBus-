import {
  confidenceOf,
  type Direction,
  type LiveBus,
  type PlaceName,
  type Route,
  type ScheduledArrival,
} from '@devbus/shared';

/** The list near you stays short: what comes within this time. */
const SOON_MS = 25 * 60_000;
/** Timetable lines shown for a single route. */
const SCHEDULED_PER_ROUTE = 3;

export type Arrival = {
  key: string;
  route: Route;
  direction: Direction;
  heading: Heading;
  /** Milliseconds since 1970. */
  time: number;
  /** Missing when the time comes from the timetable. */
  bus?: LiveBus;
  /** Only when the time comes from the timetable. Then `time` has the usual delay in it. */
  scheduledTripId?: string;
  /** The timetable's own time, without the usual delay. Only for the timetable. */
  timetableTime?: number;
  /** How late this run usually is, in seconds. Only for the timetable; null while unknown. */
  usualDelayS?: number | null;
};

export type Heading =
  /** This stop is the end of the trip. */
  | { kind: 'from'; town: PlaceName }
  /** This stop is the start of the trip. */
  | { kind: 'to'; town: PlaceName }
  | { kind: 'through'; from: PlaceName; to: PlaceName };

/** One rider, or riders with little trust: drawn dashed, with a "~" before its minutes. */
export const isLowConfidence = (bus: LiveBus) => confidenceOf(bus.position) === 'low';

export function headingAt(route: Route, direction: Direction, stopId: string): Heading {
  const outbound = direction === 'outbound';
  const [from, to] = outbound ? [route.start, route.end] : [route.end, route.start];
  if (route.stops.at(outbound ? -1 : 0)?.id === stopId) return { kind: 'from', town: from };
  if (route.stops.at(outbound ? 0 : -1)?.id === stopId) return { kind: 'to', town: to };
  return { kind: 'through', from, to };
}

type ListOptions = {
  stopId: string;
  routes: Route[];
  buses: LiveBus[];
  scheduled: ScheduledArrival[];
  now: number;
};

/** Every bus still to come, soonest first. A timetable line already driven by a live bus is left out. */
export function listArrivals({ stopId, routes, buses, scheduled, now }: ListOptions) {
  const build = (
    id: string,
    direction: Direction,
    key: string,
    time: string,
    more: Pick<Arrival, 'bus' | 'scheduledTripId' | 'timetableTime' | 'usualDelayS'> = {},
  ) => {
    const route = routes.find((candidate) => candidate.id === id);
    if (!route) return [];
    return [
      {
        key,
        route,
        direction,
        heading: headingAt(route, direction, stopId),
        time: Date.parse(time),
        ...more,
      },
    ];
  };

  const live: Arrival[] = buses.flatMap((bus) => {
    const eta = bus.etas[stopId];
    return eta ? build(bus.routeId, bus.direction, bus.position.tripId, eta, { bus }) : [];
  });

  const liveTrips = new Set(buses.map((bus) => bus.scheduledTripId));
  const timetable: Arrival[] = scheduled
    .filter(({ scheduledTripId }) => !liveTrips.has(scheduledTripId))
    .flatMap(({ routeId, direction, scheduledTripId, time, timetableTime, delayS }) =>
      build(routeId, direction, `${scheduledTripId}-${time}`, time, {
        scheduledTripId,
        timetableTime: Date.parse(timetableTime),
        usualDelayS: delayS,
      }),
    )
    .filter(({ time }) => time >= now);

  const soonest = (a: Arrival, b: Arrival) => a.time - b.time;
  return { live: live.sort(soonest), timetable: timetable.sort(soonest) };
}

type NextOptions = ListOptions & {
  /** Only this route, and further ahead. */
  routeId?: string;
};

/** Live buses first, then the timetable, each soonest first. */
export function nextArrivals({ routeId, routes, now, ...options }: NextOptions) {
  const { live, timetable } = listArrivals({
    ...options,
    now,
    routes: routeId ? routes.filter(({ id }) => id === routeId) : routes,
  });
  if (routeId) return [...live, ...timetable.slice(0, SCHEDULED_PER_ROUTE)];

  const soon = (arrival: Arrival) => arrival.time - now < SOON_MS;
  // Outside busy hours the next timetable line still shows, however far off it is.
  const scheduledSoon = timetable.filter(soon);
  return [
    ...live.filter(soon),
    ...(scheduledSoon.length > 0 ? scheduledSoon : timetable.slice(0, 1)),
  ];
}
