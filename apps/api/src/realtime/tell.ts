import type { Room, ServerToClientEvents } from '@devbus/shared';
import { Emitter } from '@socket.io/redis-emitter';
import type { FastifyBaseLogger } from 'fastify';
import type { Redis } from 'ioredis';

export type Tell = <Name extends keyof ServerToClientEvents>(
  rooms: Room[],
  name: Name,
  ...payload: Parameters<ServerToClientEvents[Name]>
) => void;

/**
 * Sends an event to phones in some rooms, through Redis, the way the workers do: every API server
 * passes it on to its own phones. A failure is only logged, as a phone that missed it asks again.
 */
export function createTell(redis: Redis, log: FastifyBaseLogger): Tell {
  const emitter = new Emitter<ServerToClientEvents>({
    publish: (channel: string, message: Buffer) =>
      redis.publish(channel, message).catch((error) => log.warn(error, 'Could not tell phones')),
  });
  return (rooms, name, ...payload) => {
    emitter.to(rooms).emit(name, ...payload);
  };
}
