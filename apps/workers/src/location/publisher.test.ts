import { ETA_CHANNEL, routeRoom, stopRoom } from '@devbus/shared';
import type { Redis } from 'ioredis';
import { pino } from 'pino';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { createPublisher, EVERY_MS, type Update } from './publisher';

const publish = vi.fn<(channel: string, message: Buffer | string) => Promise<number>>();
const redis = { publish, ping: async () => 'PONG' } as unknown as Redis;
const log = pino({ level: 'silent' });

beforeEach(() => {
  vi.useFakeTimers();
  publish.mockReset().mockResolvedValue(1);
});
afterEach(() => {
  vi.useRealTimers();
});

const toPhones = () => publish.mock.calls.filter(([channel]) => channel !== ETA_CHANNEL);
const toAlerts = () =>
  publish.mock.calls
    .filter(([channel]) => channel === ETA_CHANNEL)
    .map(([, message]) => JSON.parse(String(message)) as unknown);

/** The packed messages so far: the event, with the status or the metres it carries. */
const sent = () =>
  toPhones().map(([, message]) => {
    const text = message.toString('latin1');
    const event = /bus\.position|bus\.eta|trip\.status/.exec(text)?.[0];
    return [event, /live|completed|\d\d:\d\d/.exec(text.replace(event ?? '', ''))?.[0]].join(' ');
  });

const base = { tripId: 'trip-1', routeId: 'r1', stopIds: ['s1', 's2'] };
/** Positions are told apart by their minute. */
const place = (minute: number, change: Partial<Update> = {}): Update => ({
  ...base,
  now: {
    position: {
      tripId: base.tripId,
      lat: 31.5,
      lng: 76.5,
      heading: null,
      distanceAlong: 100,
      speed: 9,
      sharers: 1,
      trusted: 1,
      confidence: 0.4,
      updatedAt: `2026-01-17T04:0${minute}:00Z`,
    },
    etas: { s2: `2026-01-17T05:0${minute}:00Z` },
    delayS: null,
  },
  ...change,
});

it('sends a bus at once, then the newest place every 3 seconds', () => {
  const publisher = createPublisher(redis, log);
  publisher.update(place(0, { status: 'live' }));
  expect(sent()).toEqual(['trip.status live', 'bus.position 04:00', 'bus.eta 05:00']);

  publish.mockClear();
  for (const minute of [1, 2, 3]) publisher.update(place(minute));
  vi.advanceTimersByTime(EVERY_MS - 1);
  expect(sent()).toEqual([]);
  vi.advanceTimersByTime(1);
  expect(sent()).toEqual(['bus.position 04:03', 'bus.eta 05:03']);

  // Nothing new: nothing is sent, and the next update goes out at once again.
  publish.mockClear();
  vi.advanceTimersByTime(10 * EVERY_MS);
  expect(sent()).toEqual([]);
  publisher.update(place(4));
  expect(sent()).toHaveLength(2);
});

it('limits each bus by itself', () => {
  const publisher = createPublisher(redis, log);
  publisher.update(place(0));
  publisher.update(place(1, { tripId: 'trip-2' }));
  expect(sent()).toHaveLength(4);
});

it('never loses a change of status', () => {
  const publisher = createPublisher(redis, log);
  publisher.update(place(0));
  publish.mockClear();
  publisher.update({ ...base, status: 'completed' });
  vi.advanceTimersByTime(EVERY_MS);
  expect(sent()).toEqual(['trip.status completed']);

  publish.mockClear();
  publisher.update(place(1, { status: 'live' }));
  publisher.update(place(2));
  vi.advanceTimersByTime(EVERY_MS);
  expect(sent()).toEqual(['trip.status live', 'bus.position 04:02', 'bus.eta 05:02']);
});

it('tells the route and the stops ahead, and every stop about the status', () => {
  createPublisher(redis, log).update(place(0, { status: 'live' }));
  const rooms = toPhones().map(([, message]) =>
    [routeRoom('r1'), stopRoom('s1'), stopRoom('s2')].filter((room) => message.includes(room)),
  );
  expect(rooms).toEqual([
    ['route:r1', 'stop:s1', 'stop:s2'],
    ['route:r1', 'stop:s2'],
    ['route:r1', 'stop:s2'],
  ]);
});

it('sends what is waiting before it stops, and survives a broken Redis', async () => {
  publish.mockRejectedValue(new Error('Connection is closed'));
  const publisher = createPublisher(redis, log);
  publisher.update(place(0));
  publisher.update({ ...base, status: 'completed' });
  publish.mockClear();
  await publisher.stop();
  expect(sent()).toEqual(['trip.status completed']);
  expect(vi.getTimerCount()).toBe(0);
});

it('tells the alerts worker each ETA it tells the phones', () => {
  const publisher = createPublisher(redis, log);
  publisher.update(place(0, { status: 'live' }));
  publisher.update({ ...base, status: 'completed' });
  vi.advanceTimersByTime(EVERY_MS);
  expect(toAlerts()).toEqual([
    {
      tripId: 'trip-1',
      routeId: 'r1',
      etas: { s2: '2026-01-17T05:00:00Z' },
      delayS: null,
      trusted: 1,
    },
  ]);
});
