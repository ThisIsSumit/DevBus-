import type { BusPosition, LiveBus } from '@devbus/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { UNA_ROUTE_ID } from '../../../mocks/ids';
import { MockLiveService } from '../../../mocks/MockLiveService';
import { mockTransitService } from '../../../mocks/mockTransitService';
import { routes } from '../../../mocks/routes';
import { formatClock, indiaDate, minutesUntil, startOfDay, weekday } from '../../lib/time';
import { YOUR_STOP_ID } from '../../stores/mapSelection';

import { isLowConfidence, nextArrivals } from './arrivals';
import { applyEta, applyPosition, applyStatus, createUpdateGate, keepNewer } from './liveUpdates';
import { minutesSilent } from './silence';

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
  const updated = find(applyEta(buses, { tripId: 'una-b-1', etas: later, delayS: 600 }));
  expect(updated?.passedAt).toHaveProperty(stopIds[0]!);
  expect(updated?.delayS).toBe(600);
  expect(
    find(applyStatus(buses, { tripId: 'una-b-1', routeId: UNA_ROUTE_ID, status: 'completed' })),
  ).toBeUndefined();
});

it('never puts a bus back when an old answer or an old update comes late', async () => {
  const answer = new MockLiveService(mockTransitService).getLiveBuses(UNA_ROUTE_ID);
  await vi.advanceTimersByTimeAsync(300);
  const old = await answer;
  const [first] = old as [LiveBus];
  const updatedAt = new Date(Date.parse(first.position.updatedAt) + 3000).toISOString();
  const moved = { ...first.position, distanceAlong: 5, updatedAt };
  const shown = applyPosition(old, moved);

  expect(keepNewer(old, shown)[0]?.position).toEqual(moved);
  expect(keepNewer(shown, old)[0]?.position).toEqual(moved);
  expect(applyPosition(shown, first.position)[0]?.position).toEqual(moved);
  // The answer decides which buses there are.
  expect(keepNewer(old.slice(1), shown)).toHaveLength(old.length - 1);
  expect(keepNewer(old)).toEqual(old);
});

it('calls a bus silent after a minute', () => {
  const now = Date.parse('2026-01-17T04:05:00Z');
  const ago = (seconds: number) => minutesSilent(new Date(now - seconds * 1000).toISOString(), now);
  // The last one is a phone whose clock is behind.
  expect([0, 59, 60, 119, 120, -30].map(ago)).toEqual([0, 0, 1, 1, 2, 0]);
});

it('works in India time', () => {
  const lateEvening = Date.parse('2026-01-17T19:00:00Z');
  expect(formatClock(lateEvening)).toBe('00:30');
  expect(indiaDate(lateEvening)).toBe('2026-01-18');
  expect(weekday(lateEvening)).toBe(7);
  expect(formatClock(startOfDay(lateEvening))).toBe('00:00');
  expect(minutesUntil(418_000, 0)).toBe(7);
});

it('shows a bus with fewer than two trusted riders in the low-confidence style', () => {
  const bus = (sharers: number, trusted: number) =>
    ({ position: { sharers, trusted } }) as unknown as LiveBus;
  // One rider of low trust, or one from a mock-location app, which the server counts as untrusted.
  expect(isLowConfidence(bus(1, 0))).toBe(true);
  expect(isLowConfidence(bus(1, 1))).toBe(true);
  // Two sharing, but one of them doubted.
  expect(isLowConfidence(bus(2, 1))).toBe(true);
  expect(isLowConfidence(bus(2, 2))).toBe(false);
});

describe('back after a gap', () => {
  const position = (tripId: string, distanceAlong: number, updatedAt: string) =>
    ({ tripId, distanceAlong, updatedAt }) as BusPosition;
  const bus = (at: BusPosition) => ({ position: at }) as LiveBus;

  it('shows the buses as they are now before what was heard meanwhile', async () => {
    let shown = [bus(position('a', 1000, '2026-01-17T03:00:00Z'))];
    const writes: number[] = [];
    let answer: (buses: LiveBus[]) => void = () => undefined;
    const gate = createUpdateGate<LiveBus[]>({
      write: (_routeId, change) => {
        shown = change(shown);
        writes.push(shown[0]!.position.distanceAlong);
      },
      refetch: () =>
        new Promise<void>((resolve) => {
          answer = (buses) => {
            shown = buses;
            resolve();
          };
        }),
    });

    gate.resync('route');
    // Heard while the answer is on its way: held back, or the old bus would move a little first.
    gate.add('route', (buses) => applyPosition(buses, position('a', 9200, '2026-01-17T04:05:20Z')));
    gate.flush();
    expect(writes).toEqual([]);

    answer([bus(position('a', 9000, '2026-01-17T04:05:00Z'))]);
    await vi.waitFor(() => expect(writes).toEqual([9200]));
  });

  it('still shows the updates when the answer fails', async () => {
    const writes: string[] = [];
    const gate = createUpdateGate<string[]>({
      write: (routeId) => void writes.push(routeId),
      refetch: () => Promise.reject(new TypeError('Network request failed')),
    });
    gate.resync('route');
    gate.add('route', (data) => data);
    gate.add('other', (data) => data);
    gate.flush();
    expect(writes).toEqual(['other']);
    await vi.waitFor(() => expect(writes).toEqual(['other', 'route']));
  });
});
