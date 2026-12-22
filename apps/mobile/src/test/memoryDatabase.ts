import { DatabaseSync } from 'node:sqlite';

import type { Sql } from '../lib/sql';

/** Node's own SQLite in place of the phone's. */
export function memoryDatabase(): Sql {
  const db = new DatabaseSync(':memory:');
  return {
    execSync: (source) => db.exec(source),
    runSync: (source, params) => db.prepare(source).run(...params),
    getAllSync: <Row>(source: string, params: (string | number | null)[]) =>
      db.prepare(source).all(...params) as Row[],
  };
}
