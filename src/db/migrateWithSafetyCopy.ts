import { migrate } from 'drizzle-orm/expo-sqlite/migrator';
import { File } from 'expo-file-system';

import migrations from '../../drizzle/migrations';
import { closeDb, db, getRawDb, reopenDb } from './client';
import { safeMigrate, type SafeMigrateDeps } from './safeMigrate';

const BACKUP_SUFFIX = '.pre-migration';
const RESTORING_SUFFIX = '.restoring';

const toUri = (p: string) => (p.startsWith('file://') ? p : `file://${p}`);

const remove = (f: File) => {
  if (f.exists) f.delete();
};

/** Synchronous copy: `File.copy` is async in expo-file-system 58 and must not race the migration. */
function replace(from: File, to: File) {
  remove(to);
  from.copySync(to);
}

let inFlight: Promise<void> | null = null;

/** Device wiring for safeMigrate: expo-sqlite handle + expo-file-system copies next to the DB. */
export function migrateWithSafetyCopy(): Promise<void> {
  // One run at a time (React StrictMode runs effects twice; Try again can overlap a slow run).
  if (!inFlight) {
    inFlight = run().finally(() => {
      inFlight = null;
    });
  }
  return inFlight;
}

async function run(): Promise<void> {
  const path = getRawDb().databasePath;
  const main = new File(toUri(path));
  const wal = new File(toUri(`${path}-wal`));
  const shm = new File(toUri(`${path}-shm`));
  const journalFile = new File(toUri(`${path}-journal`));
  const copy = new File(toUri(`${path}${BACKUP_SUFFIX}`));
  // A fresh object each time: moveSync re-points the File it is called on to the destination.
  const restoring = () => new File(toUri(`${path}${RESTORING_SUFFIX}`));

  const deps: SafeMigrateDeps = {
    dbFileExists: () => main.exists,
    // Errors other than "no table" propagate: an unreadable file is not a fresh install.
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
    backupExists: () => copy.exists,
    checkpoint: () => {
      // busy=1 means the WAL was not fully copied into the main file; a copy would miss data.
      const r = getRawDb().getFirstSync<{ busy: number }>('PRAGMA wal_checkpoint(TRUNCATE);');
      if (r && Number(r.busy) !== 0) throw new Error('checkpoint incomplete');
    },
    backup: () => replace(main, copy),
    closeDb,
    restore: () => {
      // Stale sidecars would be replayed onto the restored file and corrupt it.
      remove(wal);
      remove(shm);
      remove(journalFile);
      // Copy beside the DB first, then swap in, so a crash never leaves a half-written DB file
      // (a missing one is recovered from the copy on the next start).
      const tmp = restoring();
      replace(copy, tmp);
      remove(main);
      tmp.moveSync(main);
    },
    reopenDb,
    discardBackup: () => {
      remove(copy);
      remove(restoring());
    },
    migrate: () => migrate(db, migrations),
  };
  return safeMigrate(migrations.journal, deps);
}
