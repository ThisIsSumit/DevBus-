import { DatabaseSync } from 'node:sqlite';

import type { Sql } from '../features/sharing/queue';

/** Node's own SQLite in place of the phone's. */
export function memoryDatabase(): Sql {
  const db = new DatabaseSync(':memory:');
  return {
    execSync: (source) => db.exec(source),
    runSync: (source, params) => db.prepare(source).run(...params),
    getAllSync: <Row>(source: string, params: (string | number)[]) =>
      db.prepare(source).all(...params) as Row[],
  };
}
