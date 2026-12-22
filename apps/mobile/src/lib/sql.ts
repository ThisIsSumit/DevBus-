type Value = string | number | null;

/** The part of an expo-sqlite database the app uses. The tests bring their own. */
export type Sql = {
  execSync(source: string): void;
  runSync(source: string, params: Value[]): unknown;
  getAllSync<Row>(source: string, params: Value[]): Row[];
};

/** All or nothing. */
export function inTransaction(db: Sql, work: () => void) {
  db.execSync('BEGIN');
  try {
    work();
    db.execSync('COMMIT');
  } catch (error) {
    db.execSync('ROLLBACK');
    throw error;
  }
}
