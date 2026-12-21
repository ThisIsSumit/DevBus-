import { createDb } from '@devbus/db';
import { Redis } from 'ioredis';
import { pino } from 'pino';

import { createAlertsWorker } from './alerts';
import { cleanupWorker } from './cleanup';
import { readEnv } from './env';
import { etaWorker } from './eta';
import { locationWorker } from './location';

const env = readEnv(process.env);
const log = pino({
  level: env.LOG_LEVEL,
  ...(env.NODE_ENV === 'development' && {
    transport: { target: 'pino-pretty', options: { ignore: 'pid,hostname' } },
  }),
});

const { db, close } = createDb(env.DATABASE_URL);
const redis = new Redis(env.REDIS_URL);
redis.on('error', (error) => log.error(error, 'Redis'));

const alertsWorker = createAlertsWorker({ accessToken: env.EXPO_ACCESS_TOKEN });
const stops: (() => void | Promise<void>)[] = [];
for (const worker of [locationWorker, etaWorker, alertsWorker, cleanupWorker]) {
  if (worker.built) {
    stops.push(await worker.start({ db, redis, log: log.child({ worker: worker.name }) }));
  }
  log.info(`${worker.name}: ${worker.built ? 'started' : 'not built yet'}`);
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    // Lets a batch that has been read be saved first.
    await Promise.all(stops.map((stop) => stop()));
    redis.disconnect();
    await close();
    process.exit(0);
  });
}
