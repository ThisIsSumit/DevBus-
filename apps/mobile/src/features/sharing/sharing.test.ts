import { locationBatch, type LocationPoint } from '@devbus/shared';
import { beforeEach, expect, it, vi } from 'vitest';

import { UNA_ROUTE_ID } from '../../../mocks/ids';
import { routes } from '../../../mocks/routes';

import { atUsualSpeed } from './replay/gpx';
import { fixesOf } from './replay/track';

/** The phone and the server, as far as sharing can see them. */
const world = vi.hoisted(() => ({
  settings: new Map<string, string>(),
  gpsOn: false,
  online: true,
  signedIn: true,
  accuracy: 'fine',
  appState: 'active',
  received: [] as { tripId: string; points: unknown[] }[],
  left: [] as string[],
  told: [] as string[],
}));

vi.mock('../../lib/mmkv', () => ({
  storage: {
    getString: (key: string) => world.settings.get(key),
    set: (key: string, value: string) => void world.settings.set(key, value),
  },
}));
vi.mock('expo-sqlite', async () => {
  const { memoryDatabase } = await import('../../test/memoryDatabase');
  return { openDatabaseSync: memoryDatabase };
});
vi.mock('expo-location', () => ({
  Accuracy: { High: 4 },
  requestForegroundPermissionsAsync: async () => ({
    granted: world.accuracy !== 'none',
    android: { accuracy: world.accuracy },
  }),
  hasServicesEnabledAsync: async () => true,
  hasStartedLocationUpdatesAsync: async () => world.gpsOn,
  startLocationUpdatesAsync: async () => void (world.gpsOn = true),
  stopLocationUpdatesAsync: async () => void (world.gpsOn = false),
}));
vi.mock('expo-battery', () => ({ getBatteryLevelAsync: async () => 0.5 }));
vi.mock('expo-secure-store', () => ({}));
vi.mock('react-native', () => ({
  AppState: {
    get currentState() {
      return world.appState;
    },
  },
}));
vi.mock('expo-notifications', () => ({ getPermissionsAsync: async () => ({ granted: true }) }));
vi.mock('./notice', () => ({ tellEnded: (reason: string) => void world.told.push(reason) }));
vi.mock('../../i18n', () => ({ i18n: { t: (key: string) => key, language: 'en' } }));
vi.mock('../../lib/haptics', () => ({
  haptics: { shareStart: () => undefined, selection: () => undefined },
}));
vi.mock('../../lib/session', () => ({ getSession: async () => world.signedIn || undefined }));
vi.mock('./api/sharingService', () => {
  const online = () => {
    if (!world.online) throw new TypeError('Network request failed');
  };
  return {
    sharingService: {
      join: async (trip: { tripId: string } | { scheduledTripId: string }) => {
        online();
        return 'tripId' in trip ? trip.tripId : `trip-of-${trip.scheduledTripId}`;
      },
      sendPoints: async (tripId: string, points: LocationPoint[]) => {
        online();
        world.received.push({ tripId, points });
      },
      leave: async (tripId: string) => {
        online();
        world.left.push(tripId);
      },
    },
  };
});

type App = typeof import('./sharing') & typeof import('./share');
let app: App;
/** As after Android closed the app: everything in memory is gone. */
const openApp = async () => {
  vi.resetModules();
  app = { ...(await import('./sharing')), ...(await import('./share')) };
};

const una = routes.find(({ id }) => id === UNA_ROUTE_ID)!;
const drop = una.stops[2]!;
const trip = {
  busId: 'una-a-1',
  scheduledTripId: 'departure',
  route: una,
  direction: 'outbound' as const,
  dropStopId: drop.id,
};
const ride = () => fixesOf(atUsualSpeed(una.shape), 1, Date.now());
const points = () => world.received.flatMap((batch) => batch.points);

beforeEach(async () => {
  Object.assign(world, {
    gpsOn: false,
    online: true,
    signedIn: true,
    accuracy: 'fine',
    appState: 'active',
    received: [],
    left: [],
    told: [],
  });
  world.settings.clear();
  await openApp();
});

it('shares a trip up to the drop stop, with the screen off', async () => {
  expect(await app.startSharing(trip)).toBeUndefined();
  expect(world.gpsOn).toBe(true);
  world.appState = 'background';
  for (const fix of ride()) await app.takeFixes([fix], 'gps');

  expect(app.getShare()?.ended?.reason).toBe('drop');
  // Nothing about where the rider was is kept.
  expect(app.getShare()?.progress.saved).toBeUndefined();
  expect(world.gpsOn).toBe(false);
  expect(world.told).toEqual(['drop']);
  await vi.waitFor(() => expect(world.left).toEqual(['trip-of-departure']));
  expect(points().length).toBeGreaterThan(20);
  for (const { points: batch } of world.received) locationBatch.parse({ points: batch });
});

it('keeps the points of a stretch without signal, and says how many', async () => {
  await app.startSharing(trip);
  world.online = false;
  const fixes = ride().slice(0, 30);
  for (const fix of fixes) await app.takeFixes([fix], 'gps');
  expect(world.received).toEqual([]);

  world.online = true;
  await app.endSharing('rider');
  await vi.waitFor(() => expect(world.left).toHaveLength(1));
  expect(points()).toHaveLength(fixes.length);
});

it.each([
  ['signedOut', { signedIn: false }],
  ['notAllowed', { accuracy: 'none' }],
  ['notPrecise', { accuracy: 'coarse' }],
  ['failed', { online: false }],
])('does not start when the answer is %s', async (problem, change) => {
  Object.assign(world, change);
  expect(await app.startSharing(trip)).toBe(problem);
  expect(app.getShare()).toBeUndefined();
  expect(world.gpsOn).toBe(false);
});

it('turns the GPS off during a pause', async () => {
  await app.startSharing(trip);
  const [first, second, third] = ride();
  await app.takeFixes([first!], 'gps');
  await app.pauseSharing();
  expect(world.gpsOn).toBe(false);
  await app.takeFixes([second!], 'gps');
  await app.resumeSharing();
  expect(world.gpsOn).toBe(true);
  await app.takeFixes([third!], 'gps');
  await app.endSharing('rider');
  await vi.waitFor(() => expect(world.left).toHaveLength(1));
  expect(points()).toHaveLength(2);
});

it('joins the very trip of a bus that is live, so its riders make one bus', async () => {
  await app.startSharing({ ...trip, tripId: 'live-trip' });
  expect(app.runningShare()?.tripId).toBe('live-trip');
});

it('sends what was kept in airplane mode soon after the network is back', async () => {
  // The sender goes by the clock, so the clock follows the fixes.
  vi.useFakeTimers({ toFake: ['Date'] });
  const fixes = ride();
  const take = async (fix: (typeof fixes)[number]) => {
    vi.setSystemTime(fix.at);
    await app.takeFixes([fix], 'gps');
  };
  vi.setSystemTime(fixes[0]!.at);
  await app.startSharing(trip);
  for (const fix of fixes.slice(0, 3)) await take(fix);
  const before = points().length;
  world.online = false;
  // Two minutes, a fix every 20 s.
  for (const fix of fixes.slice(3, 9)) await take(fix);
  expect(points()).toHaveLength(before);
  world.online = true;
  await take(fixes[9]!);
  await vi.waitFor(() => expect(points()).toHaveLength(before + 7));
  vi.useRealTimers();
});

it('goes on with the trip after Android closed the app', async () => {
  await app.startSharing(trip);
  await openApp();
  expect(app.runningShare()?.tripId).toBe('trip-of-departure');
  // Started without a screen, just for a position.
  const [first] = ride();
  await app.takeFixes([first!], 'gps');
  expect(points()).toHaveLength(1);

  world.gpsOn = false;
  await app.continueSharing();
  expect(world.gpsOn).toBe(true);
});

it('does not go on with a trip from yesterday', async () => {
  await app.startSharing(trip);
  app.changeShare({ startedAt: Date.now() - 20 * 60 * 60_000 });
  world.gpsOn = false;
  await openApp();
  await app.continueSharing();
  expect(app.getShare()).toMatchObject({ ended: { reason: 'rider' }, seen: true });
  expect(world.gpsOn).toBe(false);
});

it('keeps a replay and the real GPS apart', async () => {
  await app.startSharing({ ...trip, replay: true });
  expect(world.gpsOn).toBe(false);
  const [first] = ride();
  await app.takeFixes([first!], 'gps');
  expect(points()).toHaveLength(0);
  await app.takeFixes([first!], 'replay');
  expect(points()).toHaveLength(1);
});
