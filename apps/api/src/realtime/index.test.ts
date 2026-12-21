import {
  busPosition,
  routeRoom,
  stopRoom,
  type BusPosition,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from '@devbus/shared';
import { io, type Socket } from 'socket.io-client';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { createPublisher, type Publisher } from '../../../workers/src/location/publisher';
import { buildApp } from '../app';
import { readEnv } from '../env';

import { startRealtime } from './index';

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL ?? '';
const TEST_REDIS_URL = process.env.TEST_REDIS_URL ?? '';

type Phone = Socket<ServerToClientEvents, ClientToServerEvents>;

describe.skipIf(!TEST_DATABASE_URL || !TEST_REDIS_URL)('with Redis', () => {
  const startServer = async (port = 0) => {
    const app = await buildApp(
      readEnv({
        NODE_ENV: 'test',
        LOG_LEVEL: 'silent',
        DATABASE_URL: TEST_DATABASE_URL,
        REDIS_URL: TEST_REDIS_URL,
        JWT_SECRET: 'test-secret-that-is-long-enough-123',
        PHONE_SALT: 'test-salt-that-is-long-enough-12345',
      }),
    );
    const server = startRealtime(app);
    const url = await app.listen({ port, host: '127.0.0.1' });
    return { app, server, url };
  };
  type Running = Awaited<ReturnType<typeof startServer>>;
  let one: Running;
  let two: Running;
  let publisher: Publisher;
  beforeAll(async () => {
    [one, two] = [await startServer(), await startServer()];
    publisher = createPublisher(one.app.redis, one.app.log as never);
    // Until both servers listen to Redis.
    await vi.waitFor(async () => {
      const [, count] = await one.app.redis.pubsub('NUMSUB', 'socket.io-request#/#');
      expect(Number(count)).toBeGreaterThanOrEqual(2);
    });
  });
  afterAll(async () => {
    await publisher?.stop();
    await Promise.all([one?.app.close(), two?.app.close()]);
  });

  const phones: Phone[] = [];
  afterEach(() => phones.splice(0).forEach((phone) => phone.disconnect()));

  async function phoneAt({ url, server }: Running, ...rooms: string[]) {
    const phone: Phone = io(url, { transports: ['websocket'], forceNew: true });
    phones.push(phone);
    const heard: string[] = [];
    const positions: BusPosition[] = [];
    phone.on('trip.status', ({ tripId, status }) => heard.push(`${tripId} ${status}`));
    phone.on('bus.eta', ({ tripId }) => heard.push(`${tripId} eta`));
    phone.on('bus.position', (position) => {
      heard.push(`${position.tripId} position`);
      positions.push(busPosition.strict().parse(position));
    });
    await new Promise<void>((resolve) => phone.on('connect', resolve));
    rooms.forEach((room) => phone.emit('subscribe', room));
    const joined = () => server.of('/').adapter.socketRooms(phone.id ?? '') ?? new Set<string>();
    if (rooms.length > 0) await vi.waitFor(() => expect(joined().size).toBeGreaterThan(1));
    return { phone, heard, positions, joined };
  }

  let trips = 0;
  function tell(routeId: string, stopIds: string[], status?: 'live' | 'completed') {
    trips += 1;
    const tripId = `test-trip-${trips}`;
    const position: BusPosition = {
      tripId,
      lat: 31.53,
      lng: 76.5,
      heading: null,
      distanceAlong: 3327,
      speed: 9.5,
      sharers: 2,
      trusted: 2,
      confidence: 0.7,
      updatedAt: '2026-01-17T03:10:00.000Z',
    };
    const etas = { [stopIds.at(-1)!]: '2026-01-17T03:20:00.000Z' };
    publisher.update({ tripId, routeId, stopIds, status, now: { position, etas, delayS: null } });
    return tripId;
  }

  it('brings an update of the worker to the phones of every server, once', async () => {
    const [near, far, other] = [
      await phoneAt(one, routeRoom('test-a'), stopRoom('test-s2')),
      await phoneAt(two, stopRoom('test-s2')),
      await phoneAt(one, routeRoom('test-b'), stopRoom('test-s1')),
    ];
    const tripId = tell('test-a', ['test-s1', 'test-s2'], 'live');
    const all = [`${tripId} live`, `${tripId} position`, `${tripId} eta`];
    await vi.waitFor(() => expect(near.heard).toEqual(all));
    await vi.waitFor(() => expect(far.heard).toEqual(all));
    expect(near.positions[0]).toMatchObject({ distanceAlong: 3327, heading: null });
    // Past its stop, only the status is news there.
    await vi.waitFor(() => expect(other.heard).toEqual([`${tripId} live`]));
  });

  it('stops after unsubscribe, and lets nobody into other rooms', async () => {
    const { phone, heard, joined } = await phoneAt(one, routeRoom('test-a'));
    const bad = ['bus:1', 'route:', `route:${'x'.repeat(65)}`, phone.id, 5, null, { a: 1 }];
    for (const name of bad) phone.emit('subscribe', name as string);
    phone.emit('unsubscribe', routeRoom('test-a'));
    phone.emit('subscribe', routeRoom('test-b'));
    await vi.waitFor(() => expect([...joined()]).toEqual([phone.id, routeRoom('test-b')]));
    tell('test-a', ['test-s1']);
    const tripId = tell('test-b', ['test-s1']);
    await vi.waitFor(() => expect(heard).toEqual([`${tripId} position`, `${tripId} eta`]));
  });

  it('limits the rooms of one phone', async () => {
    const rooms = Array.from({ length: 80 }, (_, n) => routeRoom(`test-${n}`));
    const { phone, joined } = await phoneAt(one, ...rooms);
    phone.emit('unsubscribe', rooms[0]!);
    await vi.waitFor(() => expect(joined().has(rooms[0]!)).toBe(false));
    expect(joined().size).toBe(50);
  });

  it('lets phones come back by themselves after a restart', { timeout: 20_000 }, async () => {
    let server = await startServer();
    const { phone } = await phoneAt(server);
    const { phone: elsewhere } = await phoneAt(one);
    const port = Number(new URL(server.url).port);
    const reason = new Promise((resolve) => phone.on('disconnect', resolve));
    const back = new Promise<void>((resolve) => phone.on('connect', resolve));
    await server.app.close();
    expect(await reason).not.toBe('io server disconnect');
    // The other servers keep their phones.
    expect(elsewhere.connected).toBe(true);
    server = await startServer(port);
    await back;
    phone.disconnect();
    await server.app.close();
  });
});
