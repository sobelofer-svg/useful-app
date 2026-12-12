import { drizzle, type ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { openDatabaseAsync, openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';

import * as schema from './schema';

export const DB_NAME = 'iep-tracker.db';

type Handle = { expoDb: SQLiteDatabase; orm: ExpoSQLiteDatabase<typeof schema> };

function wrap(expoDb: SQLiteDatabase): Handle {
  expoDb.execSync('PRAGMA foreign_keys = ON;');
  expoDb.execSync('PRAGMA secure_delete = ON;');
  return { expoDb, orm: drizzle(expoDb, { schema }) };
}

/**
 * Web: the SQLite web worker loads asynchronously, and expo-sqlite's sync calls throw until it has.
 * So the first connection is opened with the async API (see `initDb`); every later one is sync.
 */
let current: Handle | null = null;
let closed = false;

/** Opens the first connection. Call once at start, before any other database call. */
export async function initDb(): Promise<void> {
  if (current && !closed) return;
  current = wrap(await openDatabaseAsync(DB_NAME));
  closed = false;
}

const ready = (): Handle => {
  if (!current) throw new Error('Database is not open yet');
  return current;
};

export const db = new Proxy({} as ExpoSQLiteDatabase<typeof schema>, {
  get: (_t, prop) => Reflect.get(ready().orm, prop),
});

export const getRawDb = (): SQLiteDatabase => ready().expoDb;

export function closeDb(): void {
  if (closed || !current) return;
  current.expoDb.closeSync();
  closed = true;
}

export function reopenDb(): void {
  current = wrap(openDatabaseSync(DB_NAME));
  closed = false;
}
