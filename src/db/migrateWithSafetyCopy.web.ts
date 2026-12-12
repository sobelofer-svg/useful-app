import { migrate } from 'drizzle-orm/expo-sqlite/migrator';
import {
  backupDatabaseSync,
  deleteDatabaseSync,
  openDatabaseSync,
  type SQLiteDatabase,
} from 'expo-sqlite';

import migrations from '../../drizzle/migrations';
import { closeDb, db, DB_NAME, getRawDb, initDb, reopenDb } from './client.web';
import { safeMigrate } from './safeMigrate';
import { webSafetyDeps } from './webSafetyDeps';

/** Second database in the same browser storage that holds the pre-migration copy. */
export const COPY_DB_NAME = 'iep-tracker.pre-migration.db';

const hasTables = (d: SQLiteDatabase) =>
  (d.getFirstSync<{ n: number }>("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table'")
    ?.n ?? 0) > 0;

/** Opens a short-lived handle, runs `fn`, and always closes it. */
function withDb<T>(name: string, fn: (d: SQLiteDatabase) => T): T {
  const d = openDatabaseSync(name);
  try {
    return fn(d);
  } finally {
    d.closeSync();
  }
}

let inFlight: Promise<void> | null = null;

/** Browser wiring for safeMigrate: the safety copy is a second database made with backupDatabaseSync. */
export function migrateWithSafetyCopy(): Promise<void> {
  if (!inFlight) {
    inFlight = run().finally(() => {
      inFlight = null;
    });
  }
  return inFlight;
}

async function run(): Promise<void> {
  await initDb();
  const deps = webSafetyDeps({
    mainHasData: () => hasTables(getRawDb()),
    readLastAppliedMillis: () => {
      const raw = getRawDb();
      const table = raw.getFirstSync<{ n: number }>(
        "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = '__drizzle_migrations'",
      );
      if (!table?.n) return null;
      const row = raw.getFirstSync<{ created_at: number | string | null }>(
        'SELECT MAX(created_at) AS created_at FROM __drizzle_migrations',
      );
      return row?.created_at == null ? null : Number(row.created_at);
    },
    copyHasData: () => withDb(COPY_DB_NAME, hasTables),
    checkpoint: () => {
      // Best effort: the online backup reads through the connection, so an incomplete
      // checkpoint cannot lose data on web.
      getRawDb().execSync('PRAGMA wal_checkpoint(TRUNCATE);');
    },
    copyMainToCopy: () => {
      // Start from an empty copy so a stale one never mixes with the new one.
      deleteDatabaseSync(COPY_DB_NAME);
      withDb(COPY_DB_NAME, (copy) =>
        backupDatabaseSync({ sourceDatabase: getRawDb(), destDatabase: copy }),
      );
    },
    copyCopyToMain: () => {
      // The live handle is closed by safeMigrate before this runs.
      withDb(COPY_DB_NAME, (copy) =>
        withDb(DB_NAME, (main) => backupDatabaseSync({ sourceDatabase: copy, destDatabase: main })),
      );
    },
    deleteCopy: () => deleteDatabaseSync(COPY_DB_NAME),
    closeDb,
    reopenDb,
    migrate: () => migrate(db, migrations),
  });
  return safeMigrate(migrations.journal, deps);
}
