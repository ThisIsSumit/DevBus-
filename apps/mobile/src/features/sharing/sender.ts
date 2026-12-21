import { MAX_POINTS_PER_BATCH, type LocationPoint } from '@devbus/shared';

import { ApiError } from '../../lib/api';

import type { Queue } from './queue';

export const SEND_EVERY_MS = 15_000;
const LONGEST_WAIT_MS = 5 * 60_000;
/** GPS and timers are not exact. Without this, every second chance would be just too early. */
const EARLY_MS = 2000;
/** Timers stop while the app is in the background, so a request can hang there without an end. */
const HUNG_AFTER_MS = 30_000;

type Run = { since: number; done: Promise<void> };

type Api = {
  sendPoints(tripId: string, points: LocationPoint[]): Promise<void>;
  leave(tripId: string): Promise<void>;
};

/**
 * Empties the queue into the API. Without a network it tries again with the points that follow, as a
 * try then costs nothing, so they arrive soon after the network is back. After any other failure it
 * waits longer each time, to spare the battery and a server in trouble.
 */
export function createSender(queue: Queue, api: Api, now: () => number = Date.now) {
  let running: Run | undefined;
  let failures = 0;
  let notBefore = 0;

  /** Whether there was anything to send. */
  async function sendAll() {
    let sent = false;
    queue.dropOld(now());
    for (let batch = queue.next(MAX_POINTS_PER_BATCH); batch;) {
      const { tripId, points } = batch;
      await unlessRefused(api.sendPoints(tripId, points));
      queue.remove(tripId, points);
      sent = true;
      batch = queue.next(MAX_POINTS_PER_BATCH);
    }
    for (const tripId of queue.leaves()) {
      await unlessRefused(api.leave(tripId));
      queue.removeLeave(tripId);
      sent = true;
    }
    return sent;
  }

  async function follow(run: Run) {
    // A request that hung may still answer after a newer one took over.
    const latest = () => running === run;
    try {
      const sent = await sendAll();
      if (latest()) {
        failures = 0;
        if (sent) notBefore = run.since + SEND_EVERY_MS - EARLY_MS;
      }
    } catch (error) {
      if (latest()) {
        const wait = noNetwork(error)
          ? SEND_EVERY_MS
          : Math.min(SEND_EVERY_MS * 2 ** failures, LONGEST_WAIT_MS);
        failures += 1;
        notBefore = now() + wait - EARLY_MS;
      }
    } finally {
      if (latest()) running = undefined;
    }
  }

  /** Sends what waits, if it is time to. Never fails. `force` does not wait for that time. */
  function flush(force = false): Promise<void> {
    const since = now();
    if (running && since - running.since < HUNG_AFTER_MS) {
      // What was added just now may have come too late for the one that is busy.
      return force ? running.done.then(() => flush(true)) : running.done;
    }
    if (!force && since < notBefore) return Promise.resolve();
    const run: Run = { since, done: Promise.resolve() };
    running = run;
    run.done = follow(run);
    return run.done;
  }

  return {
    flush,

    /** The points that could not be sent. A queue that is only waiting for its turn is no news. */
    stuck: () => (failures > 0 ? queue.count() : 0),
  };
}

/** What fetch throws when it reached no server at all, as in airplane mode. A timeout is not this. */
const noNetwork = (error: unknown) => error instanceof TypeError;

/** The server will never accept these, so asking again would hold up everything behind them. */
async function unlessRefused(request: Promise<void>) {
  try {
    await request;
  } catch (error) {
    if (error instanceof ApiError && [400, 403, 404].includes(error.status)) return;
    throw error;
  }
}
