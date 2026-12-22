import type { LocationPoint } from '@devbus/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../../lib/api';
import { memoryDatabase } from '../../test/memoryDatabase';

import { createQueue, type Queue } from './queue';
import { createSender } from './sender';

vi.mock('expo-secure-store', () => ({}));

const NOW = Date.parse('2026-01-17T04:00:00Z');
const SECOND = 1000;
const point = (at: number): LocationPoint => ({
  recordedAt: new Date(at).toISOString(),
  lat: 31.6,
  lng: 76.5,
  accuracyM: 8,
  speed: 9.5,
  heading: 120,
  battery: 0.8,
  mocked: false,
});

let queue: Queue;
let now: number;
const sendPoints = vi.fn<(tripId: string, points: LocationPoint[]) => Promise<void>>();
const leave = vi.fn<(tripId: string) => Promise<void>>();
const senderNow = () => createSender(queue, { sendPoints, leave }, () => now);
const fill = (count: number, tripId = 'trip') => {
  for (let n = 0; n < count; n += 1) queue.add(tripId, point(NOW - (count - n) * SECOND));
};
const offline = () => Promise.reject(new TypeError('Network request failed'));

/** Fails the first time only. */
const offlineOnce = () => {
  let calls = 0;
  return () => (calls++ === 0 ? offline() : Promise.resolve());
};

beforeEach(() => {
  now = NOW;
  queue = createQueue(memoryDatabase());
  sendPoints.mockReset().mockResolvedValue();
  leave.mockReset().mockResolvedValue();
});

describe('the queue', () => {
  it('keeps no points or leaves once cleared', () => {
    fill(3);
    queue.addLeave('trip');
    queue.clear();
    expect([queue.count(), queue.leaves()]).toEqual([0, []]);
  });

  it('gives back what was put in, oldest first and one trip at a time', () => {
    queue.add('late', point(NOW - 10));
    queue.add('early', point(NOW - 20));
    queue.add('early', point(NOW - 30));
    queue.add('early', point(NOW - 30));
    expect(queue.count()).toBe(3);
    expect(queue.next(20)).toEqual({ tripId: 'early', points: [point(NOW - 30), point(NOW - 20)] });
    queue.remove('early', [point(NOW - 30), point(NOW - 20)]);
    expect(queue.next(20)?.tripId).toBe('late');
  });

  it('forgets points that the server would no longer take', () => {
    queue.add('trip', point(NOW - 25 * 60 * 60_000));
    queue.add('trip', point(NOW));
    queue.dropOld(NOW);
    expect(queue.count()).toBe(1);
  });
});

describe('the sender', () => {
  it('sends batches of 20, and leaves the trip after its last point', async () => {
    fill(45);
    queue.addLeave('trip');
    leave.mockImplementation(async () => expect(queue.count()).toBe(0));
    await senderNow().flush();
    expect(sendPoints.mock.calls.map(([, points]) => points.length)).toEqual([20, 20, 5]);
    expect(leave).toHaveBeenCalledExactlyOnceWith('trip');
    expect(queue.leaves()).toEqual([]);
  });

  it('sends at most every 15 seconds, unless told to', async () => {
    const sender = senderNow();
    for (const seconds of [0, 5, 10]) {
      now = NOW + seconds * SECOND;
      fill(1);
      await sender.flush();
    }
    expect(sendPoints).toHaveBeenCalledTimes(1);
    await sender.flush(true);
    expect(sendPoints).toHaveBeenCalledTimes(2);
  });

  it('keeps everything without a network, and tries again every 15 s', async () => {
    fill(3);
    sendPoints.mockImplementation(offline);
    const sender = senderNow();
    const tries: number[] = [];
    for (let seconds = 0; seconds <= 120; seconds += 20) {
      now = NOW + seconds * SECOND;
      const before = sendPoints.mock.calls.length;
      await sender.flush();
      if (sendPoints.mock.calls.length > before) tries.push(seconds);
    }
    // As in 2 minutes of airplane mode, with a fix every 20 s.
    expect(tries).toEqual([0, 20, 40, 60, 80, 100, 120]);
    expect(sender.stuck()).toBe(3);

    sendPoints.mockResolvedValue();
    now += 20 * SECOND;
    await sender.flush();
    expect(queue.count()).toBe(0);
  });

  it('keeps everything while the server fails, and tries less and less often', async () => {
    fill(3);
    queue.addLeave('trip');
    sendPoints.mockRejectedValue(new ApiError(503, 'unavailable'));
    const sender = senderNow();
    expect(sender.stuck()).toBe(0);

    const tries: number[] = [];
    for (let seconds = 0; seconds <= 1400; seconds += 1) {
      now = NOW + seconds * SECOND;
      const before = sendPoints.mock.calls.length;
      await sender.flush();
      if (sendPoints.mock.calls.length > before) tries.push(seconds);
    }
    // 15 s, 30 s, 1, 2 and 4 min, then every 5 min, each 2 s early.
    expect(tries).toEqual([0, 13, 41, 99, 217, 455, 753, 1051, 1349]);
    expect(sender.stuck()).toBe(3);
    expect(leave).not.toHaveBeenCalled();

    sendPoints.mockResolvedValue();
    await sender.flush(true);
    expect(queue.count()).toBe(0);
    expect(sender.stuck()).toBe(0);
    expect(leave).toHaveBeenCalledOnce();
  });

  it('still leaves a trip that ended while its last points were on their way', async () => {
    fill(1);
    const sender = senderNow();
    let arrive = () => undefined as void;
    sendPoints.mockImplementationOnce(() => new Promise((resolve) => (arrive = resolve)));
    void sender.flush();
    leave.mockImplementation(offlineOnce());
    queue.addLeave('trip');
    const ended = sender.flush(true);
    arrive();
    await ended;
    expect(queue.leaves()).toEqual([]);
  });

  it('drops a batch that the server refuses, so the others get through', async () => {
    fill(1, 'gone');
    queue.add('trip', point(NOW));
    sendPoints.mockImplementationOnce(async () => {
      throw new ApiError(403, 'forbidden');
    });
    await senderNow().flush();
    expect(sendPoints.mock.calls.map(([tripId]) => tripId)).toEqual(['gone', 'trip']);
    expect(queue.count()).toBe(0);
  });

  it.each([401, 429, 500])('keeps them when the server answers %d', async (status) => {
    fill(1);
    sendPoints.mockImplementation(async () => {
      throw new ApiError(status);
    });
    const sender = senderNow();
    await sender.flush();
    expect(sender.stuck()).toBe(1);
  });

  it('sends once at a time, but does not wait for ever for a request that hangs', async () => {
    fill(1);
    sendPoints.mockImplementationOnce(() => new Promise(() => undefined));
    const sender = senderNow();
    void sender.flush();
    now = NOW + 20 * SECOND;
    void sender.flush(true);
    expect(sendPoints).toHaveBeenCalledTimes(1);
    now = NOW + 31 * SECOND;
    await sender.flush();
    expect(sendPoints).toHaveBeenCalledTimes(2);
    expect(queue.count()).toBe(0);
  });
});
