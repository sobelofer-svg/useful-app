import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, FileMode, Paths, type FileHandle } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import type { Repositories } from '@/db/repositories';

import { readReminderSettings, reminderFromBackup, writeReminderSettings } from './reminders';

import {
  BACKUP_EXTENSION,
  BackupError,
  NO_DATA_MESSAGE,
  NotEnoughSpaceError,
  assertArchiveSize,
  assertFileSizes,
  assertRowCounts,
  backupFileName,
  buildBackupData,
  readArchiveStream,
  referencedAttachments,
  summarizeBackup,
  writeArchive,
  type ArchivePhoto,
  type StagingArea,
  type BackupData,
  type BackupSummary,
  type ParsedBackup,
} from './backup';

/** Device side of backup: reads and writes files. The format itself lives in `backup.ts`. */

const LIVE_DIR = 'attachments';
const STAGING_DIR = 'attachments-import';
const OLD_DIR = 'attachments-old';
const FILE_PREFIX = `${LIVE_DIR}/`;

/** Removes backup files (and unfinished temp files) left in the cache. Never throws. */
function clearCachedBackups() {
  try {
    const dir = new Directory(Paths.cache);
    for (const item of dir.list()) {
      if (item instanceof File && /^IEP-backup-.*\.ieptracker(\.tmp)?$/.test(item.name)) {
        item.delete();
      }
    }
  } catch {
    // Best effort.
  }
}

/**
 * For app start and Delete all data only: removes backup files left in the cache, and attachments
 * read from a backup that was never imported; they hold child data. Never throws. Exports must not
 * call this (they use `clearCachedBackups`): an import the user has not yet confirmed keeps its
 * staged files until `applyBackup` or `discardStagedBackup`.
 */
export function clearOldBackups() {
  discardStagedBackup();
  clearCachedBackups();
}

export type BackupExportResult = { summary: BackupSummary; missingFiles: number };

/** Room kept free on top of what a backup needs, for the filesystem and the app itself. */
const SPACE_MARGIN = 32 * 1024 * 1024;
/** Allowance for `backup.json` when sizing an export (its real size is known only at the end). */
const JSON_ALLOWANCE = 8 * 1024 * 1024;

/** Throws a neutral `NotEnoughSpaceError` when the phone reports less free space than `needed`. */
function assertFreeSpace(needed: number, action: 'create' | 'import') {
  let free: unknown;
  try {
    free = Paths.availableDiskSpace;
  } catch {
    return; // not reported; the write itself will fail if the disk is full
  }
  if (typeof free === 'number' && Number.isFinite(free) && free < needed + SPACE_MARGIN) {
    throw new NotEnoughSpaceError(action);
  }
}

const deleteQuietly = (item: File | Directory) => {
  try {
    if (item.exists) item.delete();
  } catch {
    // Best effort.
  }
};

const closeQuietly = (handle: FileHandle | null) => {
  try {
    handle?.close();
  } catch {
    // Best effort.
  }
};

/**
 * Reads everything currently stored (rows plus attachment files) and streams it into `target` with
 * the same writer and LIMITS as an import. Photos are read one at a time and released, so memory
 * does not grow with the backup. Throws `BackupError` when there is no data, it is too large, or
 * the disk is too full; the partly written temp file is deleted on any failure and an existing `target` is kept.
 */
async function writeCurrentArchive(
  repos: Repositories,
  target: File,
  options: { appVersion: string; now?: Date },
): Promise<{ data: BackupData; missingFiles: number }> {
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

  // Same limits as import: fail before reading photos or writing anything.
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
  assertFreeSpace(
    present.reduce((sum, p) => sum + p.size, JSON_ALLOWANCE),
    'create',
  );

  const photos: ArchivePhoto[] = present.map(({ path, file }) => ({
    path,
    read: () => file.bytes(),
  }));
  // Written under a temp name and renamed over `target` only once complete, so an existing file
  // at `target` (the safety copy) survives a failed write.
  const temp = new File(target.parentDirectory, `${target.name}.tmp`);
  let handle: FileHandle | null = null;
  try {
    deleteQuietly(temp);
    temp.create();
    handle = temp.open(FileMode.Truncate);
    const out = handle;
    const { data, missingFiles } = await writeArchive(base, photos, (chunk) =>
      out.writeBytesSync(chunk),
    );
    handle.close();
    handle = null;
    temp.moveSync(target, { overwrite: true });
    // Files already absent before reading, plus any that could not be read.
    return { data, missingFiles: wanted.length - present.length + missingFiles };
  } catch (e) {
    closeQuietly(handle);
    deleteQuietly(temp);
    throw e;
  }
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

  clearCachedBackups(); // not the staged import files
  const target = new File(Paths.cache, backupFileName(options.exportedOn));
  try {
    const { data, missingFiles } = await writeCurrentArchive(repos, target, options);
    await Sharing.shareAsync(target.uri, {
      mimeType: 'application/octet-stream',
      UTI: 'public.data',
      dialogTitle: 'Minutelle backup',
    });
    return { summary: summarizeBackup(data), missingFiles };
  } finally {
    if (Platform.OS !== 'android') deleteQuietly(target);
  }
}

export type PickResult = { status: 'canceled' } | { status: 'ok'; parsed: ParsedBackup };

const stagingDir = () => new Directory(Paths.document, STAGING_DIR);

/** Writes attachments into the staging folder, one open file at a time. */
function stagingArea(dir: Directory): StagingArea {
  const fileFor = (path: string) => {
    if (!path.startsWith(FILE_PREFIX)) throw new BackupError('Unexpected attachment path.');
    return new File(dir, path.slice(FILE_PREFIX.length));
  };
  return {
    open(path) {
      const file = fileFor(path);
      file.create();
      const handle = file.open(FileMode.Truncate);
      return { write: (chunk) => handle.writeBytesSync(chunk), close: () => handle.close() };
    },
    remove: (path) => deleteQuietly(fileFor(path)),
  };
}

/**
 * Removes the folder holding files read from a chosen backup (they are child data). Safe to call
 * at any time: after a successful import the folder has already become the attachments folder.
 * Never throws.
 */
export function discardStagedBackup(): void {
  deleteQuietly(stagingDir());
}

/**
 * Lets the user choose a backup file, then streams it through validation. Attachments are written
 * to the staging folder as they are read; nothing else in the app is touched. Throws
 * `BackupError` (safe to show) when the file is not a usable backup; the staging folder is
 * removed in that case. After a successful pick the caller must either import the result or call
 * `discardStagedBackup`.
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
  let handle: FileHandle | null = null;
  try {
    assertArchiveSize(file.size); // before the file is read
    assertFreeSpace(file.size, 'import'); // the staged copy of the attachments
    discardStagedBackup(); // left by an earlier attempt
    const dir = stagingDir();
    dir.create({ idempotent: true, intermediates: true });
    handle = file.open(FileMode.ReadOnly);
    const input = handle;
    const parsed = await readArchiveStream(
      { read: (max) => input.readBytes(max) },
      stagingArea(dir),
    );
    return { status: 'ok', parsed };
  } catch (e) {
    discardStagedBackup();
    throw e;
  } finally {
    closeQuietly(handle);
    deleteQuietly(file); // the picker's cached copy holds child data
  }
}

/** Swaps the attachments folder in one step so a failed import can be undone. */
export type AttachmentStore = {
  /**
   * Checks that the staging folder (filled while the backup was read) holds `files`, and sets
   * aside any folder an earlier interrupted import left. The live folder is not touched.
   */
  stage(files: readonly string[]): void;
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
      const dir = staging();
      const gone = () =>
        new BackupError('The backup files are no longer available. Choose the file again.');
      if (!dir.exists) throw gone();
      for (const path of files) {
        if (!path.startsWith(FILE_PREFIX)) throw new BackupError('Unexpected attachment path.');
        if (!new File(dir, path.slice(FILE_PREFIX.length)).exists) throw gone();
      }
      // An earlier import that stopped between the two renames in `swap` leaves the only copy of
      // the files in the old folder. Put it back instead of deleting it.
      if (!live().exists && old().exists) old().rename(LIVE_DIR);
      remove(old());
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
export async function createPreImportCopy(
  repos: Repositories,
  options: { appVersion: string; now?: Date },
): Promise<SafetyCopyStatus> {
  try {
    await writeCurrentArchive(repos, new File(Paths.document, PRE_IMPORT_COPY_NAME), options);
    return 'created';
  } catch (e) {
    if (!(e instanceof BackupError) || e instanceof NotEnoughSpaceError) return 'failed';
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
  deleteQuietly(new File(Paths.document, `${PRE_IMPORT_COPY_NAME}.tmp`));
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
  const status = await createPreImportCopy(repos, options);
  if (status === 'too_large' || status === 'failed') {
    if (!(await options.continueWithoutCopy(status))) {
      discardStagedBackup();
      return null;
    }
  }
  const summary = applyBackup(repos, parsed, options.store);
  if (status === 'created') removePreImportCopy();
  return summary;
}
