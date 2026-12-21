import {
  busEtaUpdate,
  ETA_CHANNEL,
  OFF_BUS_CHANNEL,
  offBusFlag,
  type BusEtaUpdate,
} from '@devbus/shared';

import type { Worker } from '../worker';

import { checkBus, checkTimetable, type AlertsContext } from './check';
import { askOnBus } from './onBus';
import { expoSender, type Sender } from './push';

const TIMETABLE_EVERY_MS = 60_000;

/**
 * Sends Expo push notifications for stop alerts: with each bus.eta the location worker publishes,
 * and each minute for repeating alerts whose bus is not live. Several of these may run: Redis lets
 * each alert go off once.
 */
export function createAlertsWorker(options: { accessToken?: string; send?: Sender } = {}): Worker {
  return {
    name: 'alerts',
    built: true,
    async start(base) {
      const context: AlertsContext = {
        ...base,
        send: options.send ?? expoSender(base.log, options.accessToken),
      };
      // A subscribed connection can do nothing else.
      const listener = base.redis.duplicate();
      listener.on('error', (error) => base.log.error(error, 'Redis'));

      // Only the newest ETA of each bus waits, so a slow database never builds a queue.
      const waiting = new Map<string, BusEtaUpdate>();
      let draining: Promise<void> | undefined;
      const drain = async () => {
        for (const [tripId, bus] of waiting) {
          waiting.delete(tripId);
          try {
            await checkBus(context, bus, Date.now());
          } catch (error) {
            base.log.error(error, 'Could not check the alerts of a bus');
          }
        }
        draining = undefined;
      };
      listener.on('message', (channel: string, message: string) => {
        if (channel === OFF_BUS_CHANNEL) {
          const flag = offBusFlag.safeParse(parse(message)).data;
          if (!flag) return base.log.warn({ message }, 'Not a flag');
          askOnBus(context, flag).catch((error: unknown) =>
            base.log.error(error, 'Could not ask a rider whether they are on the bus'),
          );
          return;
        }
        if (channel !== ETA_CHANNEL) return;
        const bus = busEtaUpdate.safeParse(parse(message)).data;
        if (!bus) return base.log.warn({ message }, 'Not an ETA');
        waiting.set(bus.tripId, bus);
        draining ??= drain();
      });
      await listener.subscribe(ETA_CHANNEL, OFF_BUS_CHANNEL);

      const tick = async () => {
        try {
          await checkTimetable(context, Date.now());
        } catch (error) {
          base.log.error(error, 'Could not check the repeating alerts');
        }
      };
      void tick();
      const timer = setInterval(() => void tick(), TIMETABLE_EVERY_MS);

      return async () => {
        clearInterval(timer);
        listener.disconnect();
        waiting.clear();
        await draining;
      };
    },
  };
}

function parse(message: string): unknown {
  try {
    return JSON.parse(message);
  } catch {
    return undefined;
  }
}
