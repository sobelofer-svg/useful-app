import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import type { Repositories } from '@/db/repositories';

import { readReminderSettings, reminderFromBackup, writeReminderSettings } from './reminders';

import {
  BACKUP_EXTENSION,
  BackupError,
  NO_DATA_MESSAGE,
  assertArchiveSize,
  assertFileSizes,
  assertRowCounts,
  backupFileName,
  buildBackupData,
  createArchive,
  dropMissingAttachments,
  readArchive,
  referencedAttachments,
  summarizeBackup,
  type BackupData,
  type BackupSummary,
  type ParsedBackup,
} from './backup';

/** Device side of backup: reads and writes files. The format itself lives in `backup.ts`. */

const LIVE_DIR = 'attachments';
const STAGING_DIR = 'attachments-import';
const OLD_DIR = 'attachments-old';
const FILE_PREFIX = `${LIVE_DIR}/`;

/** Removes backup files left in the cache; they hold child data. Never throws. */
export function clearOldBackups() {
  try {
    const dir = new Directory(Paths.cache);
    for (const item of dir.list()) {
      if (item instanceof File && /^IEP-backup-.*\.ieptracker$/.test(item.name)) item.delete();
    }
  } catch {
    // Best effort.
  }
}

export type BackupExportResult = { summary: BackupSummary; missingFiles: number };

/**
 * Reads everything currently stored (rows plus attachment files) and zips it with the same
 * builder and LIMITS as an export. Throws `BackupError` when there is no data or it is too large.
 */
function buildCurrentArchive(
  repos: Repositories,
  options: { appVersion: string; now?: Date },
): { data: BackupData; archive: Uint8Array; missingFiles: number } {
  const children = repos.child.list();
  if (children.length === 0) throw new BackupError(NO_DATA_MESSAGE);
  const base = buildBackupData(
    {
      children,
      services: children.flatMap((c) => repos.service.listByChild(c.id, { includeArchived: true })),
      sessions: repos.session.list(),
      contacts: children.flatMap((c) => repos.contact.listByChild(c.id)),
      settings: repos.setting.getAll(),
    },
    { exportedAt: (options.now ?? new Date()).toISOString(), appVersion: options.appVersion },
  );

  // Same limits as import: fail before reading photos into memory or writing anything.
  assertRowCounts(base);

  // A record whose file is gone keeps its text; only the dead reference is left out.
  const wanted = referencedAttachments(base);
  const present: { path: string; file: File; size: number }[] = [];
  for (const path of wanted) {
    try {
      const file = new File(Paths.document, path);
      if (file.exists) present.push({ path, file, size: file.size });
    } catch {
      // Treated as missing.
    }
  }
  assertFileSizes(present.map((p) => p.size));
  const files = new Map<string, Uint8Array>();
  for (const { path, file } of present) {
    try {
      files.set(path, file.bytesSync());
    } catch {
      // Treated as missing.
    }
  }
  const data = dropMissingAttachments(base, new Set(files.keys()));
  const archive = createArchive(data, files);
  return { data, archive, missingFiles: wanted.length - files.size };
}

/**
 * Builds `IEP-backup-YYYY-MM-DD.ieptracker` in the cache and opens the share sheet. The temp file
 * is removed afterwards (on Android the receiving app may read it after the sheet closes, so it
 * is removed on the next export or app start instead). Throws if sharing is unavailable.
 */
export async function exportBackup(
  repos: Repositories,
  options: { exportedOn: string; appVersion: string; now?: Date },
): Promise<BackupExportResult> {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available');

  const { data, archive, missingFiles } = buildCurrentArchive(repos, options);

  clearOldBackups();
  const target = new File(Paths.cache, backupFileName(options.exportedOn));
  try {
    if (target.exists) target.delete();
    target.create();
    target.writeSync(archive);
    await Sharing.shareAsync(target.uri, {
      mimeType: 'application/octet-stream',
      UTI: 'public.data',
      dialogTitle: 'Minutelle backup',
    });
  } finally {
    if (Platform.OS !== 'android') {
      try {
        if (target.exists) target.delete();
      } catch {
        // Best effort.
      }
    }
  }
  return { summary: summarizeBackup(data), missingFiles };
}

export type PickResult = { status: 'canceled' } | { status: 'ok'; parsed: ParsedBackup };

/**
 * Lets the user choose a backup file, then reads and fully validates it. Nothing is written to
 * the app. Throws `BackupError` (safe to show) when the file is not a usable backup.
 */
export async function pickBackup(): Promise<PickResult> {
  const picked = await DocumentPicker.getDocumentAsync({
    type: '*/*',
    copyToCacheDirectory: true,
    multiple: false,
  });
  const asset = picked.canceled ? undefined : picked.assets[0];
  if (!asset) return { status: 'canceled' };
  const file = new File(asset.uri);
  try {
    assertArchiveSize(file.size); // before the file is read into memory
    return { status: 'ok', parsed: readArchive(await file.bytes()) };
  } finally {
    try {
      if (file.exists) file.delete(); // the picker's cached copy holds child data
    } catch {
      // Best effort.
    }
  }
}

/** Swaps the attachments folder in one step so a failed import can be undone. */
export type AttachmentStore = {
  /** Writes the files into a staging folder; the live folder is not touched. */
  stage(files: ReadonlyMap<string, Uint8Array>): void;
  /** Moves the staging folder into place, keeping the old folder aside. */
  swap(): void;
  /** Undoes `stage` and `swap`. Never throws. */
  rollback(): void;
  /** Deletes the old folder after the data was committed. Never throws. */
  commit(): void;
};

export function createAttachmentStore(): AttachmentStore {
  const live = () => new Directory(Paths.document, LIVE_DIR);
  const staging = () => new Directory(Paths.document, STAGING_DIR);
  const old = () => new Directory(Paths.document, OLD_DIR);
  const remove = (d: Directory) => {
    try {
      if (d.exists) d.delete();
    } catch {
      // Best effort.
    }
  };
  let hadLive = false;
  let swapped = false;
  return {
    stage(files) {
      remove(staging());
      // An earlier import that stopped between the two renames in `swap` leaves the only copy of
      // the files in the old folder. Put it back instead of deleting it.
      if (!live().exists && old().exists) old().rename(LIVE_DIR);
      remove(old());
      const dir = staging();
      dir.create({ idempotent: true, intermediates: true });
      for (const [path, bytes] of files) {
        if (!path.startsWith(FILE_PREFIX)) throw new BackupError('Unexpected attachment path.');
        const file = new File(dir, path.slice(FILE_PREFIX.length));
        file.create();
        file.writeSync(bytes);
      }
    },
    swap() {
      hadLive = live().exists;
      if (hadLive) live().rename(OLD_DIR);
      try {
        staging().rename(LIVE_DIR);
      } catch (e) {
        if (hadLive) old().rename(LIVE_DIR);
        throw e;
      }
      swapped = true;
    },
    rollback() {
      try {
        if (swapped) {
          remove(live());
          if (hadLive) old().rename(LIVE_DIR);
          swapped = false;
        } else {
          remove(staging());
        }
      } catch {
        // Best effort; the database was not changed.
      }
    },
    commit() {
      remove(old());
    },
  };
}

/**
 * Replaces ALL current data with the backup. Order: files are staged first, then one database
 * transaction replaces the rows and swaps the attachments folder. If anything fails, the
 * transaction rolls back and the old folder is restored, so existing data stays as it was.
 */
export function applyBackup(
  repos: Repositories,
  parsed: ParsedBackup,
  store: AttachmentStore = createAttachmentStore(),
): BackupSummary {
  const { data, files } = parsed;
  try {
    store.stage(files);
    repos.transaction((r) => {
      r.backup.replaceAll({
        children: data.children,
        services: data.services,
        sessions: data.sessions,
        contacts: data.contacts,
      });
      // Only reminder preferences come back. Consent and app lock stay as they are on this phone.
      const restored = reminderFromBackup(data.settings, readReminderSettings(r));
      if (restored) writeReminderSettings(r, restored);
      store.swap();
    });
  } catch (e) {
    store.rollback();
    throw e;
  }
  store.commit();
  // The replaced rows are deleted data: rewrite the file so they do not linger in free pages.
  try {
    repos.maintenance.compact();
  } catch {
    // The import already committed; compaction only removes leftovers from the file.
  }
  return summarizeBackup(data);
}

// ---------------------------------------------------------------------------------------------
// Safety copy before an import

/** File name of the local copy kept while an import replaces the data. Lives in the document dir. */
export const PRE_IMPORT_COPY_NAME = `pre-import-backup.${BACKUP_EXTENSION}`;

export type SafetyCopyStatus = 'created' | 'no_data' | 'too_large' | 'failed';

/**
 * Writes the current data to `pre-import-backup.ieptracker` in the app's document folder (never
 * shared, never leaves the phone). Not gated by the plan: it is safety, not export. Never throws.
 * `no_data`: nothing to copy. `too_large`: over the backup LIMITS. `failed`: any other error.
 */
export function createPreImportCopy(
  repos: Repositories,
  options: { appVersion: string; now?: Date },
): SafetyCopyStatus {
  try {
    const { archive } = buildCurrentArchive(repos, options);
    const target = new File(Paths.document, PRE_IMPORT_COPY_NAME);
    if (target.exists) target.delete();
    target.create();
    target.writeSync(archive);
    return 'created';
  } catch (e) {
    if (!(e instanceof BackupError)) return 'failed';
    return e.message === NO_DATA_MESSAGE ? 'no_data' : 'too_large';
  }
}

/** Removes the safety copy; it holds the child's records. Never throws. */
export function removePreImportCopy(): void {
  try {
    const target = new File(Paths.document, PRE_IMPORT_COPY_NAME);
    if (target.exists) target.delete();
  } catch {
    // Best effort.
  }
}

/**
 * Import with a local safety copy: copy current data, replace it with the backup, then delete the
 * copy. If the import fails the copy stays and the error is rethrown (existing data is rolled back
 * by `applyBackup`). If the copy cannot be made, `continueWithoutCopy` decides; returns null when
 * it answers false and nothing was changed.
 */
export async function importWithSafetyCopy(
  repos: Repositories,
  parsed: ParsedBackup,
  options: {
    appVersion: string;
    continueWithoutCopy: (status: 'too_large' | 'failed') => Promise<boolean>;
    store?: AttachmentStore;
    now?: Date;
  },
): Promise<BackupSummary | null> {
  const status = createPreImportCopy(repos, options);
  if (status === 'too_large' || status === 'failed') {
    if (!(await options.continueWithoutCopy(status))) return null;
  }
  const summary = applyBackup(repos, parsed, options.store);
  if (status === 'created') removePreImportCopy();
  return summary;
}
