import type { ClientToServerEvents, ServerToClientEvents } from '@devbus/shared';
import { io, type Socket } from 'socket.io-client';

import { baseUrl } from './api';

export type BusSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/** Not connected until connect() is called. */
export function createSocket(): BusSocket {
  return io(baseUrl(), { autoConnect: false, transports: ['websocket'] });
}
