import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

import {
  routeRoom,
  stopRoom,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from '@devbus/shared';
import { Server } from 'socket.io';
import { io } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { BusSocket } from '../../../lib/socket';

import { SocketLiveService } from './SocketLiveService';

vi.mock('../../../lib/session', () => ({}));

const UNA = routeRoom('una');
const SHIMLA = routeRoom('shimla');
const ended = { tripId: 'trip-1', routeId: 'una', status: 'completed' } as const;

describe('SocketLiveService', () => {
  let server: Server<ClientToServerEvents, ServerToClientEvents>;
  let port: number;
  let socket: BusSocket;
  let service: SocketLiveService;
  /** Every message of every phone, in order. */
  let asked: string[];
  let connections: number;

  async function startServer(at = 0) {
    const http = createServer();
    server = new Server(http, { transports: ['websocket'] });
    server.on('connection', (client) => {
      connections += 1;
      client.on('subscribe', (room) => {
        asked.push(`+${room}`);
        void client.join(room);
      });
      client.on('unsubscribe', (room) => {
        asked.push(`-${room}`);
        void client.leave(room);
      });
    });
    await new Promise<void>((resolve) => http.listen(at, '127.0.0.1', resolve));
    port = (http.address() as AddressInfo).port;
  }
  const stopServer = async () => {
    server.engine.close();
    await server.close();
  };

  beforeEach(async () => {
    asked = [];
    connections = 0;
    await startServer();
    service = new SocketLiveService(() => {
      socket = io(`http://127.0.0.1:${port}`, {
        autoConnect: false,
        forceNew: true,
        transports: ['websocket'],
        reconnectionDelay: 50,
        reconnectionDelayMax: 50,
      });
      return socket;
    });
  });
  afterEach(async () => {
    socket?.disconnect();
    await stopServer();
  });

  const told = async (count: number, list = asked) =>
    vi.waitFor(() => expect(list).toHaveLength(count));

  it('joins each room once, however many listen, and leaves with the last one', async () => {
    const status = vi.fn();
    const leave = [
      service.subscribe(UNA, { 'trip.status': status }),
      service.subscribe(UNA, { 'trip.status': status }),
      service.subscribe(SHIMLA, {}),
    ];
    await told(2);
    expect(asked).toEqual([`+${UNA}`, `+${SHIMLA}`]);
    // In both rooms, yet it comes once to each listener.
    server.to([UNA, SHIMLA]).emit('trip.status', ended);
    await vi.waitFor(() => expect(status).toHaveBeenCalledTimes(2));
    expect(status).toHaveBeenLastCalledWith(ended);

    service.subscribe(stopRoom('s1'), {});
    leave[0]!();
    leave[0]!();
    leave[1]!();
    await told(4);
    expect(asked.slice(2)).toEqual([`+${stopRoom('s1')}`, `-${UNA}`]);
    expect(connections).toBe(1);
  });

  it('closes in the background, and in the foreground joins again and asks what it missed', async () => {
    const missed = vi.fn();
    service.subscribe(UNA, { missed });
    await told(1);
    expect(missed).toHaveBeenCalledTimes(1);

    service.setActive(false);
    await vi.waitFor(() => expect(server.of('/').sockets.size).toBe(0));
    // A screen may change its rooms meanwhile. That opens nothing.
    service.subscribe(SHIMLA, {});
    expect(socket.active).toBe(false);

    service.setActive(true);
    service.setActive(true);
    await told(3);
    expect(asked.slice(1)).toEqual([`+${UNA}`, `+${SHIMLA}`]);
    expect(missed).toHaveBeenCalledTimes(2);
    expect(connections).toBe(2);
  });

  it('comes back by itself when the connection is lost', async () => {
    const missed = vi.fn();
    service.subscribe(UNA, { missed });
    await told(1);
    await stopServer();
    await vi.waitFor(() => expect(socket.connected).toBe(false));
    await startServer(port);
    await told(2);
    expect(missed).toHaveBeenCalledTimes(2);
  });

  it('still asks for the buses once when only the live connection fails', async () => {
    const missed = vi.fn();
    service.subscribe(UNA, { missed });
    await told(1);
    service.setActive(false);
    await stopServer();

    const failures = vi.fn();
    socket.on('connect_error', failures);
    service.setActive(true);
    await vi.waitFor(() => expect(failures.mock.calls.length).toBeGreaterThan(2));
    expect(missed).toHaveBeenCalledTimes(2);
    await startServer(port);
    await told(2);
    expect(missed).toHaveBeenCalledTimes(3);
  });
});
