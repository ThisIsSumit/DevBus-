import { createDb } from '@devbus/db';
import { Redis } from 'ioredis';
import { z } from 'zod';

import { cleanupWorker } from './cleanup';
import { etaWorker } from './eta';
import { locationWorker } from './location';
import { notifyWorker } from './notify';

const env = z.object({ DATABASE_URL: z.url(), REDIS_URL: z.url() }).parse(process.env);

const { db, close } = createDb(env.DATABASE_URL);
const redis = new Redis(env.REDIS_URL);
redis.on('error', (error) => console.error('Redis:', error.message));

for (const worker of [locationWorker, etaWorker, notifyWorker, cleanupWorker]) {
  if (worker.built) await worker.start({ db, redis });
  console.log(`${worker.name}: ${worker.built ? 'started' : 'not built yet'}`);
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    redis.disconnect();
    await close();
    process.exit(0);
  });
}
