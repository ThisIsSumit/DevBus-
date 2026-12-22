import type { Route } from '@devbus/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { queryClient } from '../../lib/queryClient';
import { YOUR_STOP_ID } from '../../stores/mapSelection';

import { SimulatedLiveService } from './SimulatedLiveService';

vi.mock('../tracking/queries', () => ({
  routesQuery: { queryKey: ['routes'], queryFn: () => Promise.reject(new Error('no server')) },
}));

/** Due north from Hamirpur, 20 km, with your stop in the middle. */
const routeNumber = (n: number): Route => ({
  id: `route-${n}`,
  code: `R${n}`,
  nameEn: `Route ${n}`,
  nameHi: `रूट ${n}`,
  start: { en: 'Hamirpur', hi: 'हमीरपुर' },
  end: { en: 'North', hi: 'उत्तर' },
  shape: [
    { lat: 31.68, lng: 76.52 },
    { lat: 31.86, lng: 76.52 },
  ],
  lengthM: 20_000,
  stops: [
    { id: 'first', nameEn: 'First', nameHi: 'पहला', lat: 31.68, lng: 76.52, distanceAlongM: 0 },
    {
      id: YOUR_STOP_ID,
      nameEn: 'Yours',
      nameHi: 'आपका',
      lat: 31.77,
      lng: 76.52,
      distanceAlongM: 10_000,
    },
    { id: 'last', nameEn: 'Last', nameHi: 'आख़िरी', lat: 31.86, lng: 76.52, distanceAlongM: 20_000 },
  ],
});

const routes = Array.from({ length: 6 }, (_, n) => routeNumber(n));

describe('simulated live buses', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    queryClient.setQueryData(['routes'], routes);
  });
  afterEach(() => {
    vi.useRealTimers();
    queryClient.clear();
  });

  it('puts ten buses on the first five routes, near your stop', async () => {
    const service = new SimulatedLiveService();
    const buses = (await Promise.all(routes.map(({ id }) => service.getLiveBuses(id)))).flat();
    expect(buses).toHaveLength(10);
    expect(new Set(buses.map(({ position }) => position.tripId)).size).toBe(10);
    for (const { position } of buses) {
      expect(Math.abs(position.distanceAlong - 10_000)).toBeLessThanOrEqual(2500);
      expect(position.lat).toBeGreaterThan(31.68);
      expect(position.lat).toBeLessThan(31.86);
    }
  });

  it('sends each bus on, every 15 seconds, the way it drives', async () => {
    const service = new SimulatedLiveService();
    const [outbound, inbound] = await service.getLiveBuses('route-0');
    const positions: { tripId: string; distanceAlong: number }[] = [];
    const leave = service.subscribe('route:route-0', {
      'bus.position': (position) => positions.push(position),
    });
    await vi.advanceTimersByTimeAsync(15_000);
    leave();
    expect(positions).toHaveLength(2);
    const after = (tripId: string) => positions.find((p) => p.tripId === tripId)!.distanceAlong;
    expect(after(outbound!.position.tripId)).toBeCloseTo(outbound!.position.distanceAlong + 150);
    expect(after(inbound!.position.tripId)).toBeCloseTo(inbound!.position.distanceAlong - 150);
  });
});
