import { room, type ClientToServerEvents, type ServerToClientEvents } from '@devbus/shared';
import type { FastifyInstance } from 'fastify';
import { Server } from 'socket.io';

/** Phones join route:{id} and stop:{id}. Workers will publish the updates for each room. */
export function startRealtime(app: FastifyInstance, origins: string[]) {
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(app.server, {
    cors: { origin: origins },
  });

  io.on('connection', (socket) => {
    socket.on('subscribe', (name) => {
      if (room.safeParse(name).success) socket.join(name);
    });
    socket.on('unsubscribe', (name) => {
      if (room.safeParse(name).success) socket.leave(name);
    });
  });

  app.addHook('preClose', async () => {
    io.disconnectSockets(true);
  });
  return io;
}
