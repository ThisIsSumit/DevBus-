import {
  dutyTrip,
  impact as impactSchema,
  liveBus,
  repeatingAlert,
  route as routeSchema,
  routeRoom,
  scheduledTrip,
  serverEvents,
  stopRoom,
  type BusEta,
  type BusPosition,
  type TripStatusChange,
} from '@devbus/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { distanceBetween } from '../src/lib/geo';

import { repeatingAlerts } from './alerts';
import { impact } from './impact';
import { shiftOn } from './mockConductorService';
import { MockLiveService } from './MockLiveService';
import { routes } from './routes';
import { scheduledTrips } from './scheduledTrips';

const HAMIRPUR = 'hamirpur-bus-stand';

describe('mock data', () => {
  it('fits the shared schemas', () => {
    expect(routes).toHaveLength(5);
    routes.forEach((route) => routeSchema.parse(route));
    scheduledTrips.forEach((trip) => scheduledTrip.parse(trip));
    repeatingAlerts.forEach((alert) => repeatingAlert.parse(alert));
    impactSchema.parse(impact);
  });

  it('keeps every stop on its road, in order', () => {
    for (const { shape, stops, lengthM } of routes) {
      const distances = stops.map((stop) => stop.distanceAlongM);
      expect(distances).toEqual([...distances].sort((a, b) => a - b));
      expect(distances.at(-1)).toBeCloseTo(lengthM);
      for (const stop of stops) {
        expect(Math.min(...shape.map((point) => distanceBetween(point, stop)))).toBeLessThan(1);
      }
    }
  });

  it('points repeating alerts at trips and stops that exist', () => {
    const stopIds = routes.flatMap((route) => route.stops.map((stop) => stop.id));
    for (const alert of repeatingAlerts) {
      expect(stopIds).toContain(alert.stopId);
      const trip = scheduledTrips.find(({ id }) => id === alert.scheduledTripId);
      // Each of them is for the stop where its trip sets off.
      expect(trip?.departTime).toBe(alert.time);
    }
  });

  it('gives a conductor the shift of the design', () => {
    const trips = shiftOn('una');
    trips.forEach((trip) => dutyTrip.parse(trip));
    expect(trips.map((trip) => `${trip.departTime} ${trip.direction} ${trip.status}`)).toEqual([
      '07:30 outbound done',
      '09:05 inbound done',
      '11:40 outbound live',
      '14:15 inbound next',
    ]);
    for (const { id } of routes) {
      expect(shiftOn(id).map(({ status }) => status)).toContain('live');
    }
  });
});

describe('MockLiveService', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-01-17T04:05:00Z') });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const getLiveBuses = async (service: MockLiveService, routeId: string) => {
    const answer = service.getLiveBuses(routeId);
    await vi.advanceTimersByTimeAsync(300);
    return answer;
  };

  it('starts with the buses shown in the designs', async () => {
    const service = new MockLiveService();
    const buses = await getLiveBuses(service, 'una');
    buses.forEach((bus) => liveBus.parse(bus));
    expect(buses).toHaveLength(3);

    const first = buses.find((bus) => bus.position.tripId === 'una-a-1');
    const minutes = (Date.parse(first?.etas[HAMIRPUR] ?? '') - Date.now()) / 60_000;
    expect(Math.round(minutes)).toBe(7);
    expect(first?.position.sharers).toBe(2);
    expect(Object.keys(first?.passedAt ?? {})).toContain('una-bus-stand');
    expect(await getLiveBuses(service, 'mandi')).toEqual([]);
  });

  it('gives each bus its own line of the timetable, at any hour', async () => {
    for (let hour = 0; hour < 24; hour++) {
      vi.setSystemTime(new Date(Date.UTC(2026, 0, 17, hour)));
      const buses = await getLiveBuses(new MockLiveService(), 'una');
      expect(new Set(buses.map((bus) => bus.scheduledTripId)).size).toBe(buses.length);
    }
  });

  it('moves each bus along the road every 3 s', () => {
    const positions: BusPosition[] = [];
    const etas: BusEta[] = [];
    new MockLiveService().subscribe(routeRoom('una'), {
      'bus.position': (position) => positions.push(position),
      'bus.eta': (eta) => etas.push(eta),
    });
    vi.advanceTimersByTime(2999);
    expect(positions).toHaveLength(0);
    vi.advanceTimersByTime(60_001);

    positions.forEach((position) => serverEvents['bus.position'].parse(position));
    etas.forEach((eta) => serverEvents['bus.eta'].parse(eta));
    const path = positions.filter((position) => position.tripId === 'una-a-1');
    expect(path).toHaveLength(21);
    path.slice(1).forEach((position, index) => {
      const before = path[index]!;
      // Towards Hamirpur, which is where the shape starts; never faster than 42 km/h.
      expect(position.distanceAlong).toBeLessThanOrEqual(before.distanceAlong);
      expect(distanceBetween(before, position)).toBeLessThan(36);
    });
    expect(path[0]!.distanceAlong - path.at(-1)!.distanceAlong).toBeGreaterThan(500);
  });

  it('ends a trip at the last stop, rests, and begins the next one', async () => {
    const service = new MockLiveService();
    const statuses: TripStatusChange[] = [];
    service.subscribe(routeRoom('una'), { 'trip.status': (change) => statuses.push(change) });

    vi.advanceTimersByTime(7 * 60_000 + 3000);
    expect(statuses).toEqual([{ tripId: 'una-a-1', status: 'completed' }]);
    expect(await getLiveBuses(service, 'una')).toHaveLength(2);

    vi.advanceTimersByTime(2 * 60_000);
    expect(statuses.at(-1)).toEqual({ tripId: 'una-a-2', status: 'live' });
  });

  it('tells a stop only about buses still on their way to it', () => {
    const tripIds = new Set<string>();
    new MockLiveService().subscribe(stopRoom(HAMIRPUR), {
      'bus.position': ({ tripId }) => tripIds.add(tripId),
    });
    vi.advanceTimersByTime(3000);
    expect([...tripIds].sort()).toEqual(['dharamshala-a-1', 'una-a-1', 'una-b-1']);
  });

  it('stops its timer when the last listener leaves', () => {
    const service = new MockLiveService();
    const seen = vi.fn();
    const leave = service.subscribe(routeRoom('una'), { 'bus.position': seen });
    const leaveStop = service.subscribe(stopRoom(HAMIRPUR), {});
    leave();
    leave();
    vi.advanceTimersByTime(3000);
    expect(seen).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(1);
    leaveStop();
    expect(vi.getTimerCount()).toBe(0);
  });
});
