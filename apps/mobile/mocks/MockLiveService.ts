import {
  routeRoom,
  stopRoom,
  type LiveBus,
  type Room,
  type Route,
  type ServerToClientEvents,
} from '@devbus/shared';

import type { LiveListener, LiveService } from '../src/features/tracking/api/liveService';
import type { TransitService } from '../src/features/tracking/api/transitService';
import { measure, pointAlong } from '../src/lib/geo';
import { minutesIntoDay } from '../src/lib/time';

import { departuresOf, type Departure } from './departures';
import { placeAt, planJourney, type Call } from './journey';
import { liveBuses, type MockBus } from './liveBuses';

const UPDATE_MS = 3000;
const ANSWER_MS = 300;
/** Between reaching the last stop and setting off again from the first. */
const REST_MS = 2 * 60_000;
const DAY_MINUTES = 24 * 60;

type Run = {
  bus: MockBus;
  route: Route;
  distances: number[];
  calls: Call[];
  duration: number;
  /** When its first trip set off. */
  startedAt: number;
  scheduledTripId: string;
};

/**
 * For tests. Drives made-up buses along the routes of `transit` and reports them the way the server
 * does: positions and arrival times every 3 s, and a status change when a trip ends or begins.
 */
export class MockLiveService implements LiveService {
  private runs: Run[] = [];
  private loading: Promise<void> | undefined;
  private readonly listeners = new Map<Room, Set<LiveListener>>();
  private timer: ReturnType<typeof setInterval> | undefined;
  private tripIds = new Map<Run, string | undefined>();

  /** `startedAt` is when the buses were where `liveBuses` puts them. */
  constructor(
    private readonly transit: TransitService,
    private readonly startedAt = Date.now(),
  ) {}

  async getLiveBuses(routeId: string) {
    await Promise.all([this.load(), new Promise((resolve) => setTimeout(resolve, ANSWER_MS))]);
    const now = Date.now();
    return this.runs.flatMap((run) => {
      const live = run.route.id === routeId ? snapshot(run, now) : undefined;
      return live ? [live] : [];
    });
  }

  subscribe(room: Room, listener: LiveListener) {
    // A copy, so the same listener can join twice and leave once.
    const entry = { ...listener };
    const entries = this.listeners.get(room) ?? new Set();
    this.listeners.set(room, entries.add(entry));
    this.start();

    return () => {
      entries.delete(entry);
      if (entries.size === 0 && this.listeners.get(room) === entries) this.listeners.delete(room);
      if (this.listeners.size === 0) this.stop();
    };
  }

  /** Puts the buses on the road once the routes are there. After a failure, the next call tries again. */
  private load() {
    this.loading ??= makeRuns(this.transit, this.startedAt).then(
      (runs) => {
        this.runs = runs;
        this.noteTrips();
      },
      (error: unknown) => {
        this.loading = undefined;
        throw error;
      },
    );
    return this.loading;
  }

  private noteTrips() {
    const now = Date.now();
    this.tripIds = new Map(this.runs.map((run) => [run, snapshot(run, now)?.position.tripId]));
  }

  private start() {
    if (this.timer) return;
    this.noteTrips();
    this.load().catch(() => undefined);
    this.timer = setInterval(() => this.update(), UPDATE_MS);
  }

  private stop() {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  private update() {
    const now = Date.now();
    for (const run of this.runs) {
      const live = snapshot(run, now);
      const everyRoom = [
        routeRoom(run.route.id),
        ...run.calls.map((call) => stopRoom(call.stopId)),
      ];

      const before = this.tripIds.get(run);
      const tripId = live?.position.tripId;
      this.tripIds.set(run, tripId);
      if (before && before !== tripId) {
        this.emit(everyRoom, 'trip.status', {
          tripId: before,
          routeId: run.route.id,
          status: 'completed',
        });
      }
      if (!live || !tripId) continue;
      if (before !== tripId) {
        const routeId = run.route.id;
        this.emit(everyRoom, 'trip.status', { tripId, routeId, status: live.status });
      }

      // A stop stops hearing about a bus once the bus has gone past it.
      const rooms = [routeRoom(run.route.id), ...Object.keys(live.etas).map(stopRoom)];
      this.emit(rooms, 'bus.position', live.position);
      this.emit(rooms, 'bus.eta', { tripId, etas: live.etas, delayS: live.delayS });
    }
  }

  private emit<Name extends keyof ServerToClientEvents>(
    rooms: Room[],
    name: Name,
    payload: Parameters<ServerToClientEvents[Name]>[0],
  ) {
    for (const room of rooms) {
      // Copied, because a handler may leave the room.
      for (const listener of [...(this.listeners.get(room) ?? [])]) {
        (listener[name] as ((value: typeof payload) => void) | undefined)?.(payload);
      }
    }
  }
}

async function makeRuns(transit: TransitService, start: number): Promise<Run[]> {
  const routes = await transit.getRoutes();
  const runs = await Promise.all(
    routes.map(async (route) => {
      const buses = liveBuses.filter(({ routeCode }) => routeCode === route.code);
      if (buses.length === 0) return [];
      const departures = await departuresOf(transit, route);
      const taken = new Set<string>();
      return buses.map((bus): Run => {
        const calls = planJourney(route, bus.direction);
        const duration = calls.at(-1)?.arrive ?? 0;
        const startedAt = start - (duration - bus.minutesLeft * 60_000);
        const scheduledTripId = nearestDeparture(bus, departures, startedAt, taken);
        taken.add(scheduledTripId);
        const distances = measure(route.shape);
        return { bus, route, distances, calls, duration, startedAt, scheduledTripId };
      });
    }),
  );
  return runs.flat();
}

/** The bus as it is now, or undefined while it rests between two trips. */
/** How late a mock bus that runs late is. */
const LATE_MOCK_S = 8 * 60;

function snapshot(run: Run, now: number): LiveBus | undefined {
  const { bus, route, calls, duration } = run;
  const cycle = duration + REST_MS;
  const trip = Math.floor((now - run.startedAt) / cycle);
  const setOff = run.startedAt + trip * cycle;
  const elapsed = now - setOff;
  if (elapsed >= duration) return undefined;

  const { distance, speed } = placeAt(calls, elapsed);
  const { lat, lng, heading } = pointAlong(route.shape, run.distances, distance);
  const time = (call: Call) => [call.stopId, new Date(setOff + call.arrive).toISOString()];
  return {
    routeId: route.id,
    scheduledTripId: run.scheduledTripId,
    direction: bus.direction,
    status: bus.status,
    fullness: bus.fullness,
    breakdown: bus.breakdown ?? false,
    position: {
      tripId: `${bus.id}-${trip + 1}`,
      lat,
      lng,
      heading: bus.direction === 'outbound' ? heading : (heading + 180) % 360,
      distanceAlong: distance,
      speed,
      sharers: bus.sharers,
      // Every mock rider is trusted, so one rider alone gives low confidence, as in the designs.
      trusted: bus.sharers,
      confidence: bus.confidence,
      updatedAt: new Date(now).toISOString(),
    },
    etas: Object.fromEntries(calls.filter((call) => call.arrive > elapsed).map(time)),
    delayS: bus.status === 'delayed' ? LATE_MOCK_S : 0,
    passedAt: Object.fromEntries(calls.filter((call) => call.arrive <= elapsed).map(time)),
  };
}

/** Mock buses run at any hour, so each borrows the closest timetable line that is still free. */
function nearestDeparture(
  { id, direction }: MockBus,
  departures: Departure[],
  setOff: number,
  taken: Set<string>,
) {
  const started = minutesIntoDay(setOff);
  const gap = (departTime: string) => {
    const minutes = Math.abs(
      Number(departTime.slice(0, 2)) * 60 + Number(departTime.slice(3)) - started,
    );
    return Math.min(minutes, DAY_MINUTES - minutes);
  };
  const [nearest] = departures
    .filter((trip) => trip.direction === direction && !taken.has(trip.id))
    .sort((a, b) => gap(a.departTime) - gap(b.departTime));
  // A short timetable can have fewer departures than there are mock buses.
  return nearest?.id ?? `extra-${id}`;
}
