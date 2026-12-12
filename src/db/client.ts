import { drizzle, type ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';

import * as schema from './schema';

export const DB_NAME = 'iep-tracker.db';

function open() {
  const expoDb = openDatabaseSync(DB_NAME);
  expoDb.execSync('PRAGMA foreign_keys = ON;');
  // Overwrite deleted records with zeros so removed child data does not stay readable in the file.
  expoDb.execSync('PRAGMA secure_delete = ON;');
  return { expoDb, orm: drizzle(expoDb, { schema }) };
}

let current = open();
let closed = false;

/**
 * Stable handle: repositories keep this object, while `reopenDb` can swap the connection
 * underneath it (needed after a failed migration restores the file).
 */
export const db = new Proxy({} as ExpoSQLiteDatabase<typeof schema>, {
  get: (_t, prop) => Reflect.get(current.orm, prop),
});

export const getRawDb = (): SQLiteDatabase => current.expoDb;

/** Safe to call twice (a failed reopen leaves the closed handle in place). */
export function closeDb(): void {
  if (closed) return;
  current.expoDb.closeSync();
  closed = true;
}

export function reopenDb(): void {
  current = open();
  closed = false;
}
