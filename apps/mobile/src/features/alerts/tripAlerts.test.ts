import type { PushData } from '@devbus/shared';
import { beforeEach, expect, it, vi } from 'vitest';

import { getCurrentArrival, hideArrival } from './arrival';
import { showPushedArrival } from './push';
import { findTripAlert, removeTripAlert, setTripAlert, uploadWaiting } from './tripAlerts';

/** The server, as far as alerts can see it. */
const server = vi.hoisted(() => ({
  online: true,
  saved: [] as unknown[],
  snoozed: [] as unknown[],
  deleted: [] as string[],
}));

const kept = vi.hoisted(() => new Map<string, string>());
vi.mock('@/lib/mmkv', () => ({
  storage: {
    getString: (key: string) => (key === 'tripAlertDeletes' ? kept.get(key) : undefined),
    getBoolean: () => undefined,
    set: (key: string, value: string) => void kept.set(key, value),
  },
}));
vi.mock('expo-constants', () => ({ default: {} }));
vi.mock('expo-notifications', () => ({}));
vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));
vi.mock('./api', () => ({
  alertsService: {
    saveAlert: async (body: unknown) => {
      if (!server.online) throw new Error('Network request failed');
      server.saved.push(body);
      return { kind: 'trip', id: `server-${server.saved.length}` };
    },
    snoozeAlert: async (id: string, body: object) => void server.snoozed.push({ id, ...body }),
    deleteAlert: async (id: string) => {
      if (!server.online) throw new TypeError('Network request failed');
      server.deleted.push(id);
    },
  },
}));

const place = { tripId: 'trip-1', stopId: 'stop-1' };
const wanted = { ...place, routeId: 'route-1', minutesBefore: 5, tellIfLate: true };
/** Lets the requests on their way finish. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  removeTripAlert(place);
  hideArrival();
  server.online = true;
  server.saved = [];
  server.snoozed = [];
  server.deleted = [];
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

it('saves an alert on the server, and deletes it there', async () => {
  setTripAlert(wanted);
  await settle();
  expect(server.saved).toEqual([{ ...place, minutesBefore: 5, tellIfLate: true }]);
  expect(findTripAlert(place)?.serverId).toBe('server-1');

  removeTripAlert(place);
  await settle();
  expect(server.deleted).toEqual(['server-1']);
});

it('snoozes on the server instead of saving again, which would go off at once', async () => {
  setTripAlert(wanted);
  await settle();
  setTripAlert({ ...wanted, snoozedUntil: Date.now() + 2 * 60_000 });
  await settle();
  expect(server.saved).toHaveLength(1);
  expect(server.snoozed).toEqual([{ id: 'server-1', tripId: 'trip-1', minutes: 2 }]);
  expect(findTripAlert(place)).toMatchObject({ serverId: 'server-1', firedAt: null });
});

it('saves alerts set offline once the app is back', async () => {
  server.online = false;
  setTripAlert(wanted);
  await settle();
  expect(findTripAlert(place)?.serverId).toBeUndefined();

  server.online = true;
  uploadWaiting();
  await settle();
  expect(findTripAlert(place)?.serverId).toBe('server-1');
});

it('deletes on the server once the app is back an alert removed offline, which would still ring', async () => {
  setTripAlert(wanted);
  await settle();
  server.online = false;
  removeTripAlert(place);
  await settle();
  expect(server.deleted).toEqual([]);

  server.online = true;
  uploadWaiting();
  await settle();
  expect(server.deleted).toEqual(['server-1']);
  // Only once.
  uploadWaiting();
  await settle();
  expect(server.deleted).toEqual(['server-1']);
});

const push: Extract<PushData, { kind: 'trip' }> = {
  kind: 'trip',
  alertId: 'server-1',
  repeating: false,
  ...wanted,
  time: '2026-01-17T03:05:00.000Z',
};

it('shows an arrival push as the app’s own alert, once', async () => {
  setTripAlert(wanted);
  await settle();
  expect(showPushedArrival(push)).toBe(true);
  expect(getCurrentArrival()).toMatchObject({ ...place, alertId: 'server-1', repeating: false });
  expect(findTripAlert(place)?.firedAt).not.toBeNull();

  hideArrival();
  expect(showPushedArrival(push)).toBe(false);
  expect(getCurrentArrival()).toBeUndefined();
});

it('shows repeating alerts, which only the server keeps', () => {
  expect(showPushedArrival({ ...push, repeating: true })).toBe(true);
  expect(showPushedArrival({ ...push, repeating: true })).toBe(false);
  expect(getCurrentArrival()?.repeating).toBe(true);
});
