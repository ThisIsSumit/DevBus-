import type { Db } from '@devbus/db';
import type { Redis } from 'ioredis';
import type { Logger } from 'pino';

export type Context = { db: Db; redis: Redis; log: Logger };

export type Worker = {
  name: string;
  /** False while only the folder exists. Such workers are listed but not started. */
  built: boolean;
  /** Resolves once it runs, with what stops it. */
  start: (context: Context) => Promise<() => void | Promise<void>>;
};
