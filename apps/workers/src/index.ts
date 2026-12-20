import { createDb } from '@devbus/db';
import { Redis } from 'ioredis';
import { pino } from 'pino';

import { cleanupWorker } from './cleanup';
import { readEnv } from './env';
import { etaWorker } from './eta';
import { locationWorker } from './location';
import { notifyWorker } from './notify';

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

for (const worker of [locationWorker, etaWorker, notifyWorker, cleanupWorker]) {
  if (worker.built) await worker.start({ db, redis, log: log.child({ worker: worker.name }) });
  log.info(`${worker.name}: ${worker.built ? 'started' : 'not built yet'}`);
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    redis.disconnect();
    await close();
    process.exit(0);
  });
}
