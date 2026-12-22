import {
  indiaTime,
  locationBatch,
  type DutyDay,
  type LocationPoint,
  type Position,
} from '@devbus/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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
  joined: [] as { trip: unknown; mode: unknown }[],
  answers: [] as { tripId: string; onBus: boolean }[],
  today: { peopleToday: 0, trips: [] } as DutyDay,
}));

vi.mock('../../lib/mmkv', () => ({
  storage: {
    getString: (key: string) => world.settings.get(key),
    getBoolean: () => undefined,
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
vi.mock('expo-battery', () => ({
  getBatteryLevelAsync: async () => 0.5,
  isLowPowerModeEnabledAsync: async () => false,
}));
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
      join: async (trip: { tripId: string } | { scheduledTripId: string }, mode = 'rider') => {
        online();
        world.joined.push({ trip, mode });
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
      answerOnBus: async (tripId: string, onBus: boolean) => {
        online();
        world.answers.push({ tripId, onBus });
      },
    },
  };
});

vi.mock('../../lib/consent', () => ({ hasConsent: () => true }));
vi.mock('../conductor/api', () => ({
  conductorService: {
    getToday: async () => {
      if (!world.online) throw new TypeError('Network request failed');
      return world.today;
    },
  },
}));

type App = typeof import('./sharing') &
  typeof import('./share') &
  typeof import('./onBus') &
  typeof import('../conductor/onDuty');
let app: App;
/** As after Android closed the app: everything in memory is gone. */
const openApp = async () => {
  vi.resetModules();
  app = {
    ...(await import('./sharing')),
    ...(await import('./share')),
    ...(await import('./onBus')),
    // Loaded with the GPS task, as in index.ts.
    ...(await import('../conductor/onDuty')),
  };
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
    joined: [],
    answers: [],
    today: { peopleToday: 0, trips: [] },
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

describe('a conductor on duty', () => {
  const [start, middle] = una.stops;
  const end = una.stops.at(-1)!;
  const MINUTE = 60_000;
  const clock = (time: number) => indiaTime(time).toISOString().slice(11, 16);
  /** One leaves now, the one back 10 minutes later. */
  const now = clock(Date.now());
  const later = clock(Date.now() + 10 * MINUTE);
  beforeEach(() => {
    world.today = {
      peopleToday: 0,
      trips: [
        { scheduledTripId: 'early', direction: 'outbound', departTime: '00:00', status: 'done' },
        { scheduledTripId: 'there', direction: 'outbound', departTime: now, status: 'next' },
        { scheduledTripId: 'back', direction: 'inbound', departTime: later, status: 'next' },
      ],
    };
  });
  afterEach(() => void vi.useRealTimers());
  const fixAt = (place: Position, at = Date.now()) => ({
    lat: place.lat,
    lng: place.lng,
    at,
    accuracy: 8,
    speed: 0,
    heading: null,
  });
  const shared = () =>
    world.joined.map(({ trip, mode }) => [Object.values(trip as object)[0], mode]);

  it('shares each trip from its first stop to its last, and waits in between', async () => {
    expect(await app.goOnDuty(una)).toBeUndefined();
    expect(world.gpsOn).toBe(true);
    // On the way to the bus stand: nothing is due here.
    await app.takeFixes([fixAt(middle!)], 'gps');
    expect(app.runningShare()).toBeUndefined();

    for (const fix of ride()) await app.takeFixes([fix], 'gps');
    expect(shared()).toEqual([['there', 'conductor']]);
    expect(app.getShare()).toMatchObject({ conductor: true, dropStopId: end.id });
    expect(app.getShare()?.ended?.reason).toBe('drop');
    // At the depot: the GPS waits for the next trip, and nothing is shared.
    expect(world.gpsOn).toBe(true);
    await vi.waitFor(() => expect(world.left).toEqual(['trip-of-there']));

    await app.takeFixes([fixAt(end, Date.now() + MINUTE)], 'gps');
    expect(shared()).toHaveLength(1);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 10 * MINUTE);
    await app.takeFixes([fixAt(end)], 'gps');
    expect(shared()).toEqual([
      ['there', 'conductor'],
      ['back', 'conductor'],
    ]);
    expect(app.runningShare()).toMatchObject({ dropStopId: start!.id, conductor: true });

    // A long wait on the way does not end it.
    const from = Date.now() + MINUTE;
    for (let minute = 0; minute < 15; minute += 1) {
      await app.takeFixes([fixAt(end, from + minute * MINUTE)], 'gps');
    }
    expect(app.runningShare()).toBeDefined();

    await app.goOffDuty(una.id);
    expect(app.getShare()?.ended?.reason).toBe('rider');
    expect(world.gpsOn).toBe(false);
    // Off duty, fixes start nothing.
    await app.takeFixes([fixAt(start!)], 'gps');
    expect(world.joined).toHaveLength(2);
  });

  it('never shares a trip twice, and tries again after a failed connection', async () => {
    await app.goOnDuty(una);
    world.online = false;
    await app.takeFixes([fixAt(start!)], 'gps');
    expect(app.runningShare()).toBeUndefined();

    world.online = true;
    await app.takeFixes([fixAt(start!, Date.now() + 20_000)], 'gps');
    expect(shared()).toEqual([['there', 'conductor']]);
    await app.endSharing('drop');
    await app.takeFixes([fixAt(start!, Date.now() + 40_000)], 'gps');
    expect(world.joined).toHaveLength(1);
  });

  it('keeps watching after Android closed the app', async () => {
    await app.goOnDuty(una);
    world.gpsOn = false;
    await openApp();
    await app.continueSharing();
    expect(world.gpsOn).toBe(true);
    await app.takeFixes([fixAt(start!)], 'gps');
    expect(shared()).toEqual([['there', 'conductor']]);
  });
});

describe('doubts about the rider', () => {
  it('sends the mock-location flag with each point', async () => {
    await app.startSharing(trip);
    const [first, second] = ride();
    await app.takeFixes([{ ...first!, mocked: true }, second!], 'gps');
    await app.endSharing('rider');
    await vi.waitFor(() => expect(world.left).toHaveLength(1));
    expect(points()).toMatchObject([{ mocked: true }, { mocked: false }]);
  });

  it('asks "Are you on this bus?" only about the bus being shared', async () => {
    app.askOnBus('trip-of-departure');
    expect(app.useOnBusQuestion.getState().tripId).toBeUndefined();
    await app.startSharing(trip);
    app.askOnBus('another-trip');
    expect(app.useOnBusQuestion.getState().tripId).toBeUndefined();
    app.askOnBus('trip-of-departure');
    expect(app.useOnBusQuestion.getState().tripId).toBe('trip-of-departure');
  });

  it('goes on sharing after "yes", and stops after "no", even without a network', async () => {
    await app.startSharing(trip);
    app.askOnBus('trip-of-departure');
    await app.answerOnBus(true);
    expect(world.answers).toEqual([{ tripId: 'trip-of-departure', onBus: true }]);
    expect(app.getShare()?.ended).toBeUndefined();
    expect(app.useOnBusQuestion.getState().tripId).toBeUndefined();

    world.online = false;
    app.askOnBus('trip-of-departure');
    await app.answerOnBus(false);
    expect(app.getShare()?.ended?.reason).toBe('rider');
    expect(world.gpsOn).toBe(false);
  });
});
