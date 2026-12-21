import { DAY_MS, startOfDay } from '@devbus/shared';

import type { Context, Worker } from '../worker';

import { learn } from './nightly';

/** 02:30 in India, when hardly a bus runs. */
const NIGHTLY_AT_MS = (2 * 60 + 30) * 60_000;
const CHECK_MS = 10 * 60_000;
/** When the nightly job last finished, in milliseconds since 1970. */
const LEARNED_KEY = 'nightly:eta:at';
/** Taken while it runs, so two workers never run it together. */
const LOCK_KEY = 'nightly:eta:lock';
const LOCK_MS = 30 * 60_000;

/**
 * The ETAs themselves are worked out by the location worker with every new position, so they reach
 * phones without a further step (see predict.ts). This worker learns from the trips each night.
 */
export const etaWorker: Worker = {
  name: 'eta',
  built: true,
  async start(context) {
    const check = async () => {
      try {
        await learnIfDue(context, Date.now());
      } catch (error) {
        context.log.error(error, 'Could not learn from the trips');
      }
    };
    void check();
    const timer = setInterval(() => void check(), CHECK_MS);
    return () => clearInterval(timer);
  },
};

/** The last 02:30 in India up to now. */
export function lastDue(now: number) {
  const today = startOfDay(now) + NIGHTLY_AT_MS;
  return now >= today ? today : today - DAY_MS;
}

/** Runs the nightly job when it has not run since the last 02:30, also after a restart. */
export async function learnIfDue({ db, redis, log }: Context, now: number) {
  const learnedAt = Number((await redis.get(LEARNED_KEY)) ?? 0);
  if (learnedAt >= lastDue(now)) return false;
  if ((await redis.set(LOCK_KEY, '1', 'PX', LOCK_MS, 'NX')) !== 'OK') return false;
  try {
    const learned = await learn(db, now);
    await redis.set(LEARNED_KEY, String(now));
    log.info(learned, 'learned from the trips');
    return true;
  } finally {
    await redis.del(LOCK_KEY);
  }
}
