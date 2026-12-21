import { POINTS_STREAM } from '@devbus/shared';
import type { Redis } from 'ioredis';

import { createHistory } from '../eta/history';
import type { Worker } from '../worker';

import { endSilentTrips, GROUP, processEntries, type Context, type Entry } from './process';
import { createPublisher } from './publisher';

/** Always the same name, so after a crash the worker finds the points it had not finished. */
const CONSUMER = 'worker';
const BATCH = 200;
/** How long one read waits for points. */
const WAIT_MS = 5000;
const CHECK_SILENCE_MS = 30_000;
const LONGEST_PAUSE_MS = 30_000;

/**
 * Reads the `points` stream, snaps points to the route, drops outliers and merges riders into one
 * position per bus, which it publishes to the phones. Run only one: the points of a trip have to be handled in order.
 */
export const locationWorker: Worker = {
  name: 'location',
  built: true,
  async start(context) {
    // A connection of its own, because a read that waits blocks every other command.
    const reader = context.redis.duplicate();
    reader.on('error', (error) => context.log.error(error, 'Redis'));
    const stopping = new AbortController();
    const publisher = createPublisher(context.redis, context.log);
    const history = createHistory(context.db);
    const done = run({ ...context, publisher, history }, reader, stopping.signal);
    return async () => {
      stopping.abort();
      reader.disconnect();
      await done;
      await publisher.stop();
    };
  },
};

async function run(context: Context, reader: Redis, stopping: AbortSignal) {
  let failures = 0;
  /** First what was read before but not finished, then new points. */
  let unfinished = true;
  let checkedAt = 0;
  let ready = false;

  while (!stopping.aborted) {
    try {
      if (!ready) await createGroup(context.redis);
      ready = true;
      const entries = await read(reader, unfinished);
      if (entries.length > 0) await processEntries(context, entries, Date.now());
      else unfinished = false;
      // Not while points are waiting: after a pause of the worker, they are the missing ones.
      if (!unfinished && entries.length < BATCH && Date.now() - checkedAt > CHECK_SILENCE_MS) {
        await endSilentTrips(context, Date.now());
        checkedAt = Date.now();
      }
      failures = 0;
    } catch (error) {
      if (stopping.aborted) return;
      context.log.error(error, 'Could not handle points, trying again');
      // Redis may have lost the group, and the batch is still waiting.
      ready = false;
      unfinished = true;
      await pause(Math.min(1000 * 2 ** failures, LONGEST_PAUSE_MS), stopping);
      failures += 1;
    }
  }
}

async function createGroup(redis: Redis) {
  try {
    // From the start: points can have arrived before the first worker.
    await redis.xgroup('CREATE', POINTS_STREAM, GROUP, '0', 'MKSTREAM');
  } catch (error) {
    if (!String(error).includes('BUSYGROUP')) throw error;
  }
}

async function read(reader: Redis, unfinished: boolean) {
  const answer = (await reader.xreadgroup(
    'GROUP',
    GROUP,
    CONSUMER,
    'COUNT',
    BATCH,
    'BLOCK',
    WAIT_MS,
    'STREAMS',
    POINTS_STREAM,
    unfinished ? '0' : '>',
  )) as [stream: string, entries: Entry[]][] | null;
  return answer?.[0]?.[1] ?? [];
}

function pause(ms: number, stopping: AbortSignal) {
  return new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    stopping.addEventListener('abort', () => {
      clearTimeout(timer);
      resolve();
    });
  });
}
