import { room, type ClientToServerEvents, type ServerToClientEvents } from '@devbus/shared';
import { createAdapter } from '@socket.io/redis-adapter';
import type { FastifyInstance } from 'fastify';
import { Server } from 'socket.io';

/** More than the app ever follows at once. Keeps one phone from filling the memory. */
const MAX_ROOMS = 50;
/** Phones only send the name of a room. */
const MAX_MESSAGE_BYTES = 1000;

/**
 * Phones join route:{id} and stop:{id}. The workers publish the updates for each room through Redis,
 * and every API server passes them on to its own phones. Like GET /routes/{id}/live, it is open to
 * everyone: the buses are public.
 */
export function startRealtime(app: FastifyInstance) {
  const [publisher, subscriber] = [connect(app), connect(app)];
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(app.server, {
    adapter: createAdapter(publisher, subscriber),
    // One connection from start to end, so it does not matter which server a phone reaches.
    transports: ['websocket'],
    serveClient: false,
    maxHttpBufferSize: MAX_MESSAGE_BYTES,
  });

  io.on('connection', (socket) => {
    socket.on('subscribe', (name) => {
      // Its own id is a room too.
      if (room.safeParse(name).success && socket.rooms.size <= MAX_ROOMS) void socket.join(name);
    });
    socket.on('unsubscribe', (name) => {
      if (room.safeParse(name).success) void socket.leave(name);
    });
  });

  app.addHook('preClose', async () => {
    // Not disconnectSockets(): that reaches the phones of every server, and tells them to stay away.
    io.engine.close();
  });
  app.addHook('onClose', async () => {
    publisher.disconnect();
    subscriber.disconnect();
  });
  return io;
}

/**
 * A connection that listens cannot do anything else, so the adapter gets its own. Unlike app.redis
 * they wait for Redis, and subscribe again when it is back.
 */
function connect(app: FastifyInstance) {
  const redis = app.redis.duplicate({
    enableOfflineQueue: true,
    maxRetriesPerRequest: null,
    lazyConnect: false,
  });
  redis.on('error', (error) => app.log.error(error, 'Redis of the realtime gateway'));
  return redis;
}
