import type { Db } from '@devbus/db';
import type { Redis } from 'ioredis';

export type Context = { db: Db; redis: Redis };

export type Worker = {
  name: string;
  /** False while only the folder exists. Such workers are listed but not started. */
  built: boolean;
  start: (context: Context) => Promise<void>;
};
