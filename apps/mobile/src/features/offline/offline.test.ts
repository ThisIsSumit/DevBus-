import type { TimetableDeparture } from '@devbus/shared';
import { QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { routes } from '../../../mocks/routes';
import { scheduledTrips } from '../../../mocks/scheduledTrips';
import { memoryDatabase } from '../../test/memoryDatabase';
import { YOUR_STOP_ID } from '../../stores/mapSelection';

import { createTransitStore, type TransitStore } from './transitStore';

const world = vi.hoisted(() => ({
  store: undefined as TransitStore | undefined,
  server: 'up' as 'up' | 'offline' | 'broken',
  asked: 0,
}));

vi.mock('expo-secure-store', () => ({}));
vi.mock('expo-sqlite', () => ({}));
vi.mock('./index', () => ({ transitStore: () => world.store }));
vi.mock('../tracking/api/transitService', () => ({
  transitService: {
    async getRoutes() {
      world.asked += 1;
      if (world.server === 'offline') throw new TypeError('Network request failed');
      return routes;
    },
    async getScheduledArrivals() {
      world.asked += 1;
      if (world.server === 'offline') throw new TypeError('Network request failed');
      if (world.server === 'broken') throw new Error('Server error');
      return [];
    },
  },
}));

const { markOffline, markOnline } = await import('../../lib/connectivity');
const { routesQuery, scheduledArrivalsQuery } = await import('../tracking/queries');

/** Saturday, 09:35 in India. */
const NOW = Date.parse('2026-01-17T04:05:00Z');
const departures: TimetableDeparture[] = scheduledTrips.map((trip) => ({
  ...trip,
  typicalDelayS: null,
  delaySamples: 0,
}));

let store: TransitStore;
beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  store = createTransitStore(memoryDatabase());
  world.store = store;
  world.server = 'up';
  world.asked = 0;
  markOnline();
});
afterEach(() => vi.useRealTimers());

describe('routes, stops and the timetable on the phone', () => {
  it('gives back the routes with their stops, in order', () => {
    expect(store.routes()).toEqual([]);
    expect(store.savedAt('routes')).toBeUndefined();
    store.saveRoutes(routes, NOW);
    expect(store.routes()).toEqual(routes);
    expect(store.savedAt('routes')).toBe(NOW);
  });

  it('forgets a route or departure the server no longer has', () => {
    store.saveRoutes(routes, NOW);
    store.saveTimetable(departures, NOW);
    const [first, ...rest] = routes;
    store.saveRoutes(rest, NOW + 1000);
    expect(store.routes().map(({ id }) => id)).toEqual(rest.map(({ id }) => id));
    expect(store.departuresAt(first!.stops[1]!.id)).toEqual([]);
  });

  it('finds the departures of every route through a stop', () => {
    store.saveRoutes(routes, NOW);
    store.saveTimetable(departures, NOW);
    const through = new Set(
      routes.filter(({ stops }) => stops.some(({ id }) => id === YOUR_STOP_ID)).map(({ id }) => id),
    );
    const found = store.departuresAt(YOUR_STOP_ID);
    expect(found.length).toBeGreaterThan(0);
    const byId = (a: TimetableDeparture, b: TimetableDeparture) => a.id.localeCompare(b.id);
    expect(found.sort(byId)).toEqual(
      departures.filter(({ routeId }) => through.has(routeId)).sort(byId),
    );
  });
});

describe('without a network', () => {
  const client = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

  it('shows the routes kept on the phone at once, and keeps them when the network is gone', async () => {
    store.saveRoutes(routes, NOW - 2 * 60 * 60_000);
    const queries = client();
    expect(queries.getQueryData(routesQuery.queryKey)).toBeUndefined();
    world.server = 'offline';
    await queries.fetchQuery(routesQuery).catch(() => undefined);
    expect(queries.getQueryData(routesQuery.queryKey)).toEqual(routes);
  });

  it('works out the timetable at a stop by itself, without asking the server', async () => {
    store.saveRoutes(routes, NOW);
    store.saveTimetable(departures, NOW);
    markOffline();
    const { arrivals, fromPhone } = await client().fetchQuery(scheduledArrivalsQuery(YOUR_STOP_ID));
    expect(world.asked).toBe(0);
    expect(fromPhone).toBe(true);
    expect(arrivals.length).toBeGreaterThan(0);
    expect(arrivals.every(({ time }) => Date.parse(time) >= NOW)).toBe(true);
    expect(arrivals.map(({ time }) => time)).toEqual(arrivals.map(({ time }) => time).sort());
  });

  it('falls back to the phone when the request finds no network, but not when the server fails', async () => {
    store.saveRoutes(routes, NOW);
    store.saveTimetable(departures, NOW);
    world.server = 'offline';
    const offline = await client().fetchQuery(scheduledArrivalsQuery(YOUR_STOP_ID));
    expect(offline.fromPhone).toBe(true);

    markOnline();
    world.server = 'up';
    const online = await client().fetchQuery(scheduledArrivalsQuery(YOUR_STOP_ID));
    expect(online).toEqual({ arrivals: [], fromPhone: false });

    world.server = 'broken';
    await expect(client().fetchQuery(scheduledArrivalsQuery(YOUR_STOP_ID))).rejects.toThrow(
      'Server error',
    );
  });
});
