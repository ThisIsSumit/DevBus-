import {
  ETA_CHANNEL,
  routeRoom,
  stopRoom,
  type BusEtaUpdate,
  type BusPosition,
  type ServerToClientEvents,
  type TripStatusChange,
} from '@devbus/shared';
import { Emitter } from '@socket.io/redis-emitter';
import type { Redis } from 'ioredis';
import type { Logger } from 'pino';

/** At most one update in this time for each bus (docs/architecture.md). */
export const EVERY_MS = 3000;

/** What phones should know about one bus. */
export type Update = {
  tripId: string;
  routeId: string;
  /** Every stop of the route. */
  stopIds: string[];
  /** Only when the bus appears on the map or leaves it. */
  status?: TripStatusChange['status'];
  /** Missing once the trip is over. */
  now?: { position: BusPosition; etas: Record<string, string>; delayS: number | null };
};

export type Publisher = {
  update: (update: Update) => void;
  /** Sends what is still waiting. */
  stop: () => Promise<void>;
};

/**
 * Tells the phones through the API servers. The first update of a bus goes out at once. Those that
 * follow too soon wait, and only the newest of them is sent.
 */
export function createPublisher(redis: Redis, log: Logger): Publisher {
  const emitter = new Emitter<ServerToClientEvents>({
    // The emitter does not look at the result, and a failure nobody looks at would end the process.
    publish: (channel: string, message: Buffer) =>
      redis.publish(channel, message).catch((error) => log.warn(error, 'Could not tell phones')),
  });
  /** One for each bus that was sent less than EVERY_MS ago. */
  const recent = new Map<string, { timer: NodeJS.Timeout; waiting?: Update }>();

  const send = (update: Update) => {
    const { tripId, routeId, stopIds, status, now } = update;
    const timer = setTimeout(() => {
      const { waiting } = recent.get(tripId) ?? {};
      recent.delete(tripId);
      if (waiting) send(waiting);
    }, EVERY_MS);
    recent.set(tripId, { timer });

    if (status) {
      const rooms = [routeRoom(routeId), ...stopIds.map(stopRoom)];
      emitter.to(rooms).emit('trip.status', { tripId, routeId, status });
    }
    if (now) {
      // A stop hears nothing more about a bus that has gone past it.
      const rooms = [routeRoom(routeId), ...Object.keys(now.etas).map(stopRoom)];
      emitter.to(rooms).emit('bus.position', now.position);
      emitter.to(rooms).emit('bus.eta', { tripId, etas: now.etas, delayS: now.delayS });
      // The same for the alerts worker, which has no room to sit in.
      const { etas, delayS, position } = now;
      const forAlerts: BusEtaUpdate = { tripId, routeId, etas, delayS, trusted: position.trusted };
      redis
        .publish(ETA_CHANNEL, JSON.stringify(forAlerts))
        .catch((error) => log.warn(error, 'Could not tell the alerts worker'));
    }
  };

  return {
    update(update) {
      const last = recent.get(update.tripId);
      if (!last) return send(update);
      // A change of status must not get lost behind the next position.
      const status = update.status ?? last.waiting?.status;
      last.waiting = { ...update, status };
    },
    async stop() {
      const waiting = [...recent.values()].flatMap((bus) => bus.waiting ?? []);
      for (const { timer } of recent.values()) clearTimeout(timer);
      recent.clear();
      waiting.forEach(send);
      for (const { timer } of recent.values()) clearTimeout(timer);
      // Redis answers in order, so by now everything is sent.
      await redis.ping().catch(() => undefined);
    },
  };
}
