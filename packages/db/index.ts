import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';

import * as schema from './schema';

export function createDb(url: string) {
  const client = postgres(url);
  return { db: drizzle(client, { schema }), close: () => client.end() };
}

/** Brings the tables up to date. `folder` is packages/db/migrations, or a copy of it. */
export async function migrateDb(url: string, folder: string) {
  const client = postgres(url, { max: 1, onnotice: () => undefined });
  try {
    await migrate(drizzle(client), { migrationsFolder: folder });
  } finally {
    await client.end();
  }
}

export type Db = ReturnType<typeof createDb>['db'];
export { schema };
export { settleHelped } from './helped';
