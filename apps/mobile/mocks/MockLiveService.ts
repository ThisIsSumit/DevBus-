import {
  routeRoom,
  stopRoom,
  type LiveBus,
  type Room,
  type Route,
  type ServerToClientEvents,
} from '@devbus/shared';

import type { LiveListener, LiveService } from '../src/features/tracking/api/liveService';
import { measure, pointAlong } from '../src/lib/geo';
import { minutesIntoDay } from '../src/lib/time';

import { placeAt, planJourney, type Call } from './journey';
import { liveBuses, type MockBus } from './liveBuses';
import { routes } from './routes';
import { scheduledTrips } from './scheduledTrips';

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
 * Drives the mock buses along their routes and reports them the way the server will: positions
 * and arrival times every 3 s, and a status change when a trip ends or begins.
 */
export class MockLiveService implements LiveService {
  private readonly runs: Run[];
  private readonly listeners = new Map<Room, Set<LiveListener>>();
  private timer: ReturnType<typeof setInterval> | undefined;
  private tripIds = new Map<Run, string | undefined>();

  /** `start` is when the buses were where `liveBuses` puts them. */
  constructor(start = Date.now()) {
    const taken = new Set<string>();
    this.runs = liveBuses.map((bus) => {
      const route = routes.find(({ id }) => id === bus.routeId);
      if (!route) throw new Error(`No mock route ${bus.routeId}`);
      const calls = planJourney(route, bus.direction);
      const duration = calls.at(-1)?.arrive ?? 0;
      const startedAt = start - (duration - bus.minutesLeft * 60_000);
      const scheduledTripId = nearestDeparture(bus, startedAt, taken);
      taken.add(scheduledTripId);
      return {
        bus,
        route,
        distances: measure(route.shape),
        calls,
        duration,
        startedAt,
        scheduledTripId,
      };
    });
  }

  async getLiveBuses(routeId: string) {
    await new Promise((resolve) => setTimeout(resolve, ANSWER_MS));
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

  private start() {
    if (this.timer) return;
    const now = Date.now();
    this.tripIds = new Map(this.runs.map((run) => [run, snapshot(run, now)?.position.tripId]));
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
        this.emit(everyRoom, 'trip.status', { tripId: before, status: 'completed' });
      }
      if (!live || !tripId) continue;
      if (before !== tripId) this.emit(everyRoom, 'trip.status', { tripId, status: live.status });

      // A stop stops hearing about a bus once the bus has gone past it.
      const rooms = [routeRoom(run.route.id), ...Object.keys(live.etas).map(stopRoom)];
      this.emit(rooms, 'bus.position', live.position);
      this.emit(rooms, 'bus.eta', { tripId, etas: live.etas });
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

/** The bus as it is now, or undefined while it rests between two trips. */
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
    position: {
      tripId: `${bus.id}-${trip + 1}`,
      lat,
      lng,
      heading: bus.direction === 'outbound' ? heading : (heading + 180) % 360,
      distanceAlong: distance,
      speed,
      sharers: bus.sharers,
      confidence: bus.confidence,
      updatedAt: new Date(now).toISOString(),
    },
    etas: Object.fromEntries(calls.filter((call) => call.arrive > elapsed).map(time)),
    passedAt: Object.fromEntries(calls.filter((call) => call.arrive <= elapsed).map(time)),
  };
}

/** Mock buses run at any hour, so each borrows the closest timetable line that is still free. */
function nearestDeparture({ routeId, direction }: MockBus, setOff: number, taken: Set<string>) {
  const started = minutesIntoDay(setOff);
  const gap = (departTime: string) => {
    const minutes = Math.abs(
      Number(departTime.slice(0, 2)) * 60 + Number(departTime.slice(3)) - started,
    );
    return Math.min(minutes, DAY_MINUTES - minutes);
  };
  const [nearest] = scheduledTrips
    .filter(
      (trip) => trip.routeId === routeId && trip.direction === direction && !taken.has(trip.id),
    )
    .sort((a, b) => gap(a.departTime) - gap(b.departTime));
  if (!nearest) throw new Error(`No mock timetable for ${routeId} ${direction}`);
  return nearest.id;
}
