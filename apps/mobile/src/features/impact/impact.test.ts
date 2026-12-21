import type { Impact } from '@devbus/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { celebrates, FRESH_MS } from '../sharing/finish';
import type { Share } from '../sharing/share';

const world = vi.hoisted(() => ({ signedIn: false, asked: [] as string[] }));

vi.mock('../../lib/session', () => ({ getSession: async () => world.signedIn || undefined }));
vi.mock('../../lib/api', () => ({
  signedInApi: async (path: string, schema: { parse(value: unknown): unknown }) => {
    world.asked.push(path);
    return schema.parse(served);
  },
}));

const { apiImpactService } = await import('./api/apiImpactService');

const NOW = Date.parse('2026-12-21T12:30:00Z');
const TRIP_ID = '0b4e2a9c-3f1d-4c8e-9a6b-2d7f5e1c8a40';

const served: Impact = {
  peopleHelped: 14,
  tripsShared: 10,
  streakDays: 3,
  sharedDates: ['2026-12-19', '2026-12-20', '2026-12-21'],
  badges: ['first_ride', 'hill_climber'],
  lastTrip: {
    tripId: TRIP_ID,
    routeId: '6e7481c9-77f7-866e-854e-56ce0d8cd275',
    direction: 'inbound',
    peopleHelped: 5,
    newBadges: ['hill_climber'],
  },
};

const share = (endedAgo?: number, tripId = TRIP_ID) =>
  ({
    tripId,
    busId: 'bus',
    routeId: served.lastTrip!.routeId,
    direction: 'inbound',
    dropStopId: 'stop',
    startedAt: NOW - 60 * 60_000,
    paused: false,
    progress: {},
    ...(endedAgo !== undefined && { ended: { at: NOW - endedAgo, reason: 'rider' } }),
  }) as Share;

describe('impact', () => {
  beforeEach(() => {
    world.signedIn = false;
    world.asked = [];
  });

  it('is nothing for a guest, without asking the server', async () => {
    expect(await apiImpactService.getImpact()).toEqual({
      peopleHelped: 0,
      tripsShared: 0,
      streakDays: 0,
      sharedDates: [],
      badges: [],
      lastTrip: null,
    });
    expect(world.asked).toEqual([]);
  });

  it('asks the server for a signed-in rider', async () => {
    world.signedIn = true;
    expect(await apiImpactService.getImpact()).toEqual(served);
    expect(world.asked).toEqual(['/v1/me/impact']);
  });

  it('celebrates a trip that just ended, once the server counted it', () => {
    expect(celebrates(share(60_000), served, NOW)).toBe(true);
  });

  it('celebrates nothing the server did not count: real numbers only', () => {
    // Too short to count, or its end has not reached the server.
    expect(celebrates(share(60_000, 'another-trip'), served, NOW)).toBe(false);
    expect(celebrates(share(60_000), { ...served, lastTrip: null }, NOW)).toBe(false);
    expect(celebrates(share(60_000), undefined, NOW)).toBe(false);
  });

  it('celebrates neither a trip still shared nor one that ended long ago', () => {
    expect(celebrates(share(), served, NOW)).toBe(false);
    expect(celebrates(share(FRESH_MS + 1), served, NOW)).toBe(false);
  });
});
