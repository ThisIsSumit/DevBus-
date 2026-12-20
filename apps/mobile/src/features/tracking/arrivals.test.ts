import type { LiveBus } from '@devbus/shared';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { UNA_ROUTE_ID } from '../../../mocks/ids';
import { MockLiveService } from '../../../mocks/MockLiveService';
import { mockTransitService } from '../../../mocks/mockTransitService';
import { routes } from '../../../mocks/routes';
import { formatClock, indiaDate, minutesUntil, startOfDay, weekday } from '../../lib/time';
import { YOUR_STOP_ID } from '../../stores/mapSelection';

import { nextArrivals } from './arrivals';
import { applyEta, applyPosition, applyStatus } from './liveUpdates';

const STOP = YOUR_STOP_ID;

beforeEach(() => {
  // Saturday, 09:35 in India: the moment the Home design shows.
  vi.useFakeTimers({ now: new Date('2026-01-17T04:05:00Z') });
});
afterEach(() => {
  vi.useRealTimers();
});

async function arrivals(routeId?: string) {
  const service = new MockLiveService(mockTransitService);
  const answers = Promise.all(routes.map((route) => service.getLiveBuses(route.id)));
  const scheduled = await mockTransitService.getScheduledArrivals(STOP);
  const now = Date.now();
  await vi.advanceTimersByTimeAsync(300);
  const buses = (await answers).flat();
  return nextArrivals({ stopId: STOP, routes, buses, scheduled, now, routeId });
}

const summary = (list: Awaited<ReturnType<typeof arrivals>>) =>
  list.map(({ heading, time, bus }) =>
    [
      heading.kind === 'through' ? heading.from.en : `${heading.kind} ${heading.town.en}`,
      formatClock(time),
      bus ? 'live' : 'scheduled',
    ].join(' '),
  );

it('lists the three buses of the Home design', async () => {
  expect(summary(await arrivals())).toEqual([
    'from Una 09:42 live',
    'from Dharamshala 09:53 live',
    'to Chandigarh 09:50 scheduled',
  ]);
});

it('looks further ahead for a single route', async () => {
  const una = summary(await arrivals(UNA_ROUTE_ID));
  expect(una.slice(0, 3)).toEqual([
    'from Una 09:42 live',
    'from Una 10:09 live',
    'to Una 10:05 scheduled',
  ]);
  expect(una).toHaveLength(5);
});

it('still shows the next timetable line at night', async () => {
  vi.setSystemTime(new Date('2026-01-17T21:00:00Z'));
  expect(summary(await arrivals()).at(-1)).toBe('to Chandigarh 06:15 scheduled');
});

it('keeps a bus up to date from events', async () => {
  const answer = new MockLiveService(mockTransitService).getLiveBuses(UNA_ROUTE_ID);
  await vi.advanceTimersByTimeAsync(300);
  const buses = await answer;
  const bus = buses.find(({ position }) => position.tripId === 'una-b-1') as LiveBus;
  const find = (list: LiveBus[]) => list.find(({ position }) => position.tripId === 'una-b-1');

  const position = { ...bus.position, distanceAlong: 1 };
  expect(find(applyPosition(buses, position))?.position.distanceAlong).toBe(1);

  const stopIds = Object.keys(bus.etas);
  const later = Object.fromEntries(Object.entries(bus.etas).slice(1));
  const updated = find(applyEta(buses, { tripId: 'una-b-1', etas: later }));
  expect(updated?.passedAt).toHaveProperty(stopIds[0]!);
  expect(find(applyStatus(buses, { tripId: 'una-b-1', status: 'completed' }))).toBeUndefined();
});

it('works in India time', () => {
  const lateEvening = Date.parse('2026-01-17T19:00:00Z');
  expect(formatClock(lateEvening)).toBe('00:30');
  expect(indiaDate(lateEvening)).toBe('2026-01-18');
  expect(weekday(lateEvening)).toBe(7);
  expect(formatClock(startOfDay(lateEvening))).toBe('00:00');
  expect(minutesUntil(418_000, 0)).toBe(7);
});
