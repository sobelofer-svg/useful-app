import type { SafeMigrateDeps } from './safeMigrate';

/**
 * Browser wiring of safeMigrate. There is no file API for the SQLite file on web, so the safety
 * copy is a second SQLite database (same origin storage) filled with SQLite's online backup.
 * Everything touching expo-sqlite is injected so the flow is unit-tested with fakes.
 */
export type WebSafetyEnv = {
  /** True when the live database holds at least one table (an empty one has nothing to protect). */
  mainHasData(): boolean;
  /** Newest applied migration timestamp, or null. Throws when the database cannot be read. */
  readLastAppliedMillis(): number | null;
  /** True when the safety-copy database holds at least one table. */
  copyHasData(): boolean;
  /** Replace the copy database with the live database. */
  copyMainToCopy(): void;
  /** Replace the live database with the copy (live handle must be closed first). */
  copyCopyToMain(): void;
  /** Delete the safety-copy database. */
  deleteCopy(): void;
  closeDb(): void;
  reopenDb(): void;
  /** WAL checkpoint on the live database; throws when incomplete. */
  checkpoint(): void;
  migrate(): Promise<void>;
};

export function webSafetyDeps(env: WebSafetyEnv): SafeMigrateDeps {
  return {
    dbFileExists: () => env.mainHasData(),
    readLastAppliedMillis: () => env.readLastAppliedMillis(),
    backupExists: () => env.copyHasData(),
    checkpoint: () => env.checkpoint(),
    backup: () => env.copyMainToCopy(),
    closeDb: () => env.closeDb(),
    restore: () => env.copyCopyToMain(),
    reopenDb: () => env.reopenDb(),
    discardBackup: () => env.deleteCopy(),
    migrate: () => env.migrate(),
  };
}
