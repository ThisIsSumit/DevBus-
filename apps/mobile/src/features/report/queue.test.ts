import type { ReportBody } from '@devbus/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { memoryDatabase } from '../../test/memoryDatabase';

const world = vi.hoisted(() => ({
  answer: 'ok' as 'ok' | 'offline' | 'refused',
  sent: [] as unknown[],
}));

vi.mock('expo-secure-store', () => ({}));
vi.mock('expo-sqlite', async () => {
  const { memoryDatabase: memory } = await import('../../test/memoryDatabase');
  return { openDatabaseSync: () => memory() };
});
vi.mock('./api', () => ({
  reportService: {
    async send(report: ReportBody) {
      if (world.answer === 'offline') throw new TypeError('Network request failed');
      if (world.answer === 'refused') throw new Error('Too many reports');
      world.sent.push(report);
      return { waitingAhead: 3, cancelled: false };
    },
  },
}));

const { ApiError } = await import('../../lib/api');
const { markOffline, markOnline, isOnline } = await import('../../lib/connectivity');
const { createReportQueue, createReportSender, KEPT_MS } = await import('./queue');
const { sendReport, sendWaitingReports } = await import('./outbox');

const NOW = Date.parse('2026-01-17T04:05:00Z');
const TRIP_ID = '5d1f0c4e-8a2b-4c3d-9e6f-7a8b9c0d1e2f';
const crowded: ReportBody = { tripId: TRIP_ID, type: 'crowded', fullness: 'packed' };
const breakdown: ReportBody = { tripId: TRIP_ID, type: 'breakdown', fullness: null };

beforeEach(() => {
  world.answer = 'ok';
  world.sent = [];
  markOnline();
});

describe('the report queue', () => {
  const setUp = () => {
    const queue = createReportQueue(memoryDatabase());
    const send = vi.fn<(report: ReportBody) => Promise<unknown>>().mockResolvedValue(undefined);
    let now = NOW;
    const sender = createReportSender(queue, send, () => now);
    return { queue, send, sender, later: (ms: number) => (now += ms) };
  };

  it('keeps nothing once cleared', async () => {
    const { queue, sender } = setUp();
    queue.add(crowded, NOW - 1000);
    queue.clear();
    expect(await sender.flush()).toBe(0);
  });

  it('sends what waited, oldest first, once', async () => {
    const { queue, send, sender } = setUp();
    queue.add(crowded, NOW - 2000);
    queue.add(breakdown, NOW - 1000);
    expect(await sender.flush()).toBe(2);
    expect(send.mock.calls.map(([report]) => report.type)).toEqual(['crowded', 'breakdown']);
    expect(await sender.flush()).toBe(0);
  });

  it('keeps the rest when the network goes again, and drops what the server turns down', async () => {
    const { queue, send, sender } = setUp();
    queue.add(crowded, NOW - 3000);
    queue.add(breakdown, NOW - 2000);
    send.mockRejectedValueOnce(new ApiError(429, 'rate_limited'));
    send.mockRejectedValueOnce(new TypeError('Network request failed'));
    expect(await sender.flush()).toBe(0);
    expect(queue.waiting(NOW).map(({ report }) => report.type)).toEqual(['breakdown']);
    expect(await sender.flush()).toBe(1);
    expect(queue.waiting(NOW)).toEqual([]);
  });

  it('forgets a report too old to say anything about the bus now', async () => {
    const { queue, send, sender, later } = setUp();
    queue.add(crowded, NOW);
    later(KEPT_MS);
    expect(await sender.flush()).toBe(0);
    expect(send).not.toHaveBeenCalled();
  });
});

describe('a report without a network', () => {
  it('waits on the phone, and goes out once the network is back', async () => {
    markOffline();
    expect(await sendReport(crowded)).toBeUndefined();
    expect(world.sent).toEqual([]);

    markOnline();
    expect(await sendWaitingReports()).toBe(1);
    expect(world.sent).toEqual([crowded]);
  });

  it('waits too when the network goes while sending, and says so for the next ones', async () => {
    world.answer = 'offline';
    expect(await sendReport(breakdown)).toBeUndefined();
    world.answer = 'ok';
    expect(await sendWaitingReports()).toBe(1);
    expect(world.sent).toEqual([breakdown]);
  });

  it('is sent at once with a network, and fails as before when the server says no', async () => {
    expect(await sendReport(crowded)).toEqual({ waitingAhead: 3, cancelled: false });
    world.answer = 'refused';
    await expect(sendReport(crowded)).rejects.toThrow('Too many reports');
    expect(isOnline()).toBe(true);
  });
});
