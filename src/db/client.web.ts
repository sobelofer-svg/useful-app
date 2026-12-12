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

let markOpened: () => void = () => {};
/**
 * Resolves once this tab has opened the database. The browser database allows one connection, so
 * a tab that never gets here (another tab has the app open) must not touch shared browser files.
 */
export const dbOpened: Promise<void> = new Promise((resolve) => {
  markOpened = resolve;
});

/** Opens the first connection. Call once at start, before any other database call. */
export async function initDb(): Promise<void> {
  if (current && !closed) return;
  current = wrap(await openDatabaseAsync(DB_NAME));
  closed = false;
  markOpened();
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
