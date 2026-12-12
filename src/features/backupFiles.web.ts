/**
 * Web placeholder until W3 (backup export and import in the browser). It exists so the web build
 * never loads the phone file code. Nothing is exported or imported yet; clean-up helpers are no-ops.
 */
import type { Repositories } from '@/db/repositories';

import type { BackupSummary, ParsedBackup } from './backup';

export type BackupExportResult = { summary: BackupSummary; missingFiles: number };
export type PickResult = { status: 'canceled' } | { status: 'ok'; parsed: ParsedBackup };
export type SafetyCopyStatus = 'created' | 'no_data' | 'too_large' | 'failed';

export const PRE_IMPORT_COPY_NAME = 'pre-import-backup.ieptracker';

const NOT_YET = 'Backups are not available in the browser yet.';

export function clearOldBackups(): void {}
export function discardStagedBackup(): void {}
export function removePreImportCopy(): void {}

export async function exportBackup(
  _repos: Repositories,
  _options: { exportedOn: string; appVersion: string; now?: Date },
): Promise<BackupExportResult> {
  throw new Error(NOT_YET);
}

export async function pickBackup(): Promise<PickResult> {
  throw new Error(NOT_YET);
}

export async function importWithSafetyCopy(
  _repos: Repositories,
  _parsed: ParsedBackup,
  _options: {
    appVersion: string;
    continueWithoutCopy: (status: 'too_large' | 'failed') => Promise<boolean>;
    now?: Date;
  },
): Promise<BackupSummary | null> {
  throw new Error(NOT_YET);
}
