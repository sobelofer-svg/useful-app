/**
 * Runs pending migrations with a safety copy of the database file.
 * All side effects are injected so the flow can be unit-tested without a device.
 * Nothing is logged or reported; callers get the original error and show a neutral screen.
 */

export type MigrationJournal = { entries: { when: number; tag: string }[] };

export type SafeMigrateDeps = {
  /** True when the SQLite file is already on disk (false on a fresh install). */
  dbFileExists(): boolean;
  /**
   * Newest applied migration timestamp (`created_at` in __drizzle_migrations), or null when the
   * table is missing or empty. Must THROW (not return null) when the file cannot be read, so a
   * damaged database is never mistaken for a fresh install.
   */
  readLastAppliedMillis(): number | null;
  /** True when a pre-migration copy is on disk (left by an interrupted run). */
  backupExists(): boolean;
  /** Flush the WAL into the main file so a copy of that one file is complete. */
  checkpoint(): void;
  /** Copy the DB file to the pre-migration file, replacing any older copy. */
  backup(): void;
  /** Close the live DB handle. */
  closeDb(): void;
  /** Put the copy back over the DB file (and drop stale -wal/-shm files). */
  restore(): void;
  /** Open a fresh DB handle after a restore. */
  reopenDb(): void;
  /** Delete the pre-migration copy if present. */
  discardBackup(): void;
  /** Apply the migrations (drizzle's migrate). */
  migrate(): Promise<void>;
};

/**
 * Same rule drizzle uses when migrating: an entry is pending when it is newer than
 * the newest applied one. Returns 0 for a fresh install (nothing applied yet).
 */
export function countPendingMigrations(
  journal: MigrationJournal,
  lastAppliedMillis: number | null,
): number {
  if (lastAppliedMillis === null) return 0;
  return journal.entries.filter((e) => e.when > lastAppliedMillis).length;
}

/** Close, put the copy back, and always reopen so the app keeps a live handle. */
function restoreCopy(deps: SafeMigrateDeps): void {
  try {
    deps.closeDb();
    deps.restore();
  } finally {
    deps.reopenDb();
  }
}

export async function safeMigrate(journal: MigrationJournal, deps: SafeMigrateDeps): Promise<void> {
  const hasData = deps.dbFileExists();
  let last: number | null = null;
  if (hasData) {
    let readError: unknown = null;
    try {
      last = deps.readLastAppliedMillis();
    } catch (e) {
      readError = e;
    }
    if ((readError !== null || last === null) && deps.backupExists()) {
      // A copy only exists while a migration of real data is in progress. Finding one next to an
      // unreadable or empty database means an earlier run was killed while putting it back:
      // finish that restore instead of treating the file as a fresh install.
      restoreCopy(deps);
      last = deps.readLastAppliedMillis();
    } else if (readError !== null) {
      throw readError;
    }
  }
  const pending = countPendingMigrations(journal, last);

  if (pending === 0) {
    // Fresh install, or already up to date. Also clears a copy left by an interrupted run.
    if (hasData) deps.discardBackup();
    await deps.migrate();
    return;
  }

  try {
    deps.checkpoint();
    deps.backup();
  } catch (e) {
    // Never migrate without the safety copy; the DB is untouched so a retry is safe.
    deps.discardBackup();
    throw e;
  }

  try {
    await deps.migrate();
  } catch (e) {
    restoreCopy(deps);
    throw e;
  }
  deps.discardBackup();
}
