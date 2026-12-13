import * as DocumentPicker from 'expo-document-picker';
import { backupDatabaseSync, deleteDatabaseSync, openDatabaseSync } from 'expo-sqlite';

import { dbOpened, getRawDb } from '@/db/client.web';
import type { Repositories } from '@/db/repositories';
import {
  browserPointerStorage,
  createFolderSwap,
  folderForRows,
  setLiveFolder,
  stagingFolder,
} from '@/lib/attachmentFolder';
import { attachmentFileName } from '@/lib/attachmentPaths';
import {
  currentFolder,
  existingFolderHandle,
  readStoredFile,
  removeFolder,
  stagingFolderHandle,
} from '@/lib/browserFiles.web';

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
  type BackupSummary,
  type ParsedBackup,
} from './backup';
import { blobByteSource } from './blobByteSource';
import { readReminderSettings, reminderFromBackup, writeReminderSettings } from './reminders';
import { createStagingQueue } from './stagingQueue';

/**
 * Browser side of backup: the same `.ieptracker` bytes as the phone, built with the shared
 * `backup.ts` writer and reader. Attachments live in OPFS; an import is staged into the folder
 * that is not live and made live by flipping a pointer inside the database transaction.
 */

export type BackupExportResult = { summary: BackupSummary; missingFiles: number };
export type PickResult = { status: 'canceled' } | { status: 'ok'; parsed: ParsedBackup };
export type SafetyCopyStatus = 'created' | 'no_data' | 'too_large' | 'failed';

const FILE_PREFIX = 'attachments/';
const SPACE_MARGIN = 32 * 1024 * 1024;
const JSON_ALLOWANCE = 8 * 1024 * 1024;

/** Throws a neutral `NotEnoughSpaceError` when the browser reports less room than `needed`. */
async function assertFreeSpace(needed: number, action: 'create' | 'import') {
  let free: number | null = null;
  try {
    const { quota, usage } = await navigator.storage.estimate();
    if (typeof quota === 'number' && typeof usage === 'number') free = quota - usage;
  } catch {
    return; // not reported; the write itself fails if storage is full
  }
  if (free !== null && free < needed + SPACE_MARGIN) throw new NotEnoughSpaceError(action);
}

// Folder clean-up is serialized so a removal can never run in the middle of a new staging.
let cleanup: Promise<void> = Promise.resolve();
const removeNotLive = (): Promise<void> => {
  const name = stagingFolder(currentFolder());
  cleanup = cleanup.catch(() => {}).then(() => removeFolder(name));
  return cleanup;
};

/** How many of `names` exist in `folder`. */
async function countFiles(folder: string, names: readonly string[]): Promise<number> {
  const dir = await existingFolderHandle(folder);
  if (!dir) return 0;
  let n = 0;
  for (const name of names) {
    try {
      await dir.getFileHandle(name);
      n += 1;
    } catch {
      // Not in this folder.
    }
  }
  return n;
}

/**
 * Puts the pointer back on the folder the committed rows use, in case the browser stopped between
 * the pointer write and the database commit of an import (see `folderForRows`).
 */
async function repairPointer(): Promise<void> {
  const rows = getRawDb().getAllSync<{ path: string | null }>(
    'SELECT photo_path AS path FROM session WHERE photo_path IS NOT NULL ' +
      'UNION SELECT attachment_path AS path FROM contact WHERE attachment_path IS NOT NULL',
  );
  const names = rows.map((r) => attachmentFileName(r.path)).filter((n): n is string => !!n);
  if (names.length === 0) return;
  const live = currentFolder();
  const other = stagingFolder(live);
  const target = folderForRows(live, await countFiles(live, names), await countFiles(other, names));
  const storage = browserPointerStorage();
  if (target !== live && storage) setLiveFolder(storage, target);
}

/**
 * For app start and Delete all data: removes attachments read from a backup that was never
 * imported (or the folder an import replaced). Never throws. Waits until this tab has opened the
 * database: a second tab (which cannot open it) must not remove the folder an import in the first
 * tab is filling or has just made live.
 */
export function clearOldBackups(): void {
  void (async () => {
    try {
      await dbOpened;
      await repairPointer();
    } catch {
      return; // database not usable here; leave the folders alone
    }
    try {
      await removeNotLive();
    } catch {
      // Best effort; the next start tries again.
    }
  })();
}

/** Removes the not-live folder: files from a chosen backup are child data. Never throws. */
export function discardStagedBackup(): void {
  void removeNotLive();
}

export async function exportBackup(
  repos: Repositories,
  options: { exportedOn: string; appVersion: string; now?: Date },
): Promise<BackupExportResult> {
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
    {
      exportedAt: (options.now ?? new Date()).toISOString(),
      appVersion: options.appVersion,
    },
  );
  assertRowCounts(base);

  // A record whose file is gone keeps its text; only the dead reference is left out.
  const wanted = referencedAttachments(base);
  const present: { path: string; file: Blob }[] = [];
  for (const path of wanted) {
    const file = await readStoredFile(path);
    if (file) present.push({ path, file });
  }
  assertFileSizes(present.map((p) => p.file.size));
  await assertFreeSpace(
    present.reduce((sum, p) => sum + p.file.size, JSON_ALLOWANCE),
    'create',
  );

  const photos: ArchivePhoto[] = present.map(({ path, file }) => ({
    path,
    read: async () => new Uint8Array(await file.arrayBuffer()),
  }));
  const chunks: Uint8Array[] = [];
  const { data, missingFiles } = await writeArchive(base, photos, (chunk) =>
    chunks.push(chunk.slice()),
  );
  downloadBlob(
    new Blob(chunks as BlobPart[], { type: 'application/octet-stream' }),
    backupFileName(options.exportedOn),
  );
  return {
    summary: summarizeBackup(data),
    missingFiles: wanted.length - present.length + missingFiles,
  };
}

/** Starts a browser download of `blob` under `name`. */
function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revoked later: some browsers start reading the URL only after the click handler returns.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const gone = () =>
  new BackupError('The backup files are no longer available. Choose the file again.');

/** Writes `files` ordered by name into the staging folder; used through the queue. */
async function saveStaged(folder: string, path: string, parts: Uint8Array[]) {
  const name = attachmentFileName(path);
  if (!name) throw new BackupError('Unexpected attachment path.');
  const dir = await stagingFolderHandle(folder);
  try {
    const handle = await dir!.getFileHandle(name, { create: true });
    const writable = await handle.createWritable();
    try {
      await writable.write(new Blob(parts as BlobPart[]));
    } catch (e) {
      await writable.abort().catch(() => {});
      throw e;
    }
    await writable.close();
  } catch (e) {
    // Browser storage full: the same neutral message as on the phone.
    if (e instanceof DOMException && e.name === 'QuotaExceededError') {
      throw new NotEnoughSpaceError('import');
    }
    throw e;
  }
}

async function removeStaged(folder: string, path: string) {
  const name = attachmentFileName(path);
  if (!name) return;
  try {
    const dir = await existingFolderHandle(folder);
    await dir?.removeEntry(name);
  } catch {
    // Already gone.
  }
}

/** Checks the staging folder holds every file the rows reference. */
async function verifyStaged(files: readonly string[]): Promise<void> {
  const dir = await existingFolderHandle(stagingFolder(currentFolder()));
  if (!dir) throw gone();
  for (const path of files) {
    const name = path.startsWith(FILE_PREFIX) ? attachmentFileName(path) : null;
    if (!name) throw new BackupError('Unexpected attachment path.');
    try {
      await dir.getFileHandle(name);
    } catch {
      throw gone();
    }
  }
}

/** The chosen file, or null when the user cancelled. */
async function chooseFile(): Promise<Blob | null> {
  const picked = await DocumentPicker.getDocumentAsync({
    type: '*/*',
    copyToCacheDirectory: false,
    multiple: false,
  });
  const asset = picked.canceled ? undefined : picked.assets[0];
  if (!asset) return null;
  return asset.file ?? (await (await fetch(asset.uri)).blob());
}

/**
 * Lets the user choose a backup file and streams it through validation; attachments go to the
 * staging folder as they are read. Throws `BackupError` (safe to show) for an unusable file and
 * removes the staging folder. After a successful pick the caller imports the result or calls
 * `discardStagedBackup`.
 */
export async function pickBackup(): Promise<PickResult> {
  const file = await chooseFile();
  if (!file) return { status: 'canceled' };
  let queue: ReturnType<typeof createStagingQueue> | null = null;
  try {
    assertArchiveSize(file.size);
    await assertFreeSpace(file.size, 'import');
    await removeNotLive(); // left by an earlier attempt
    const folder = stagingFolder(currentFolder());
    await stagingFolderHandle(folder);
    queue = createStagingQueue({
      save: (path, parts) => saveStaged(folder, path, parts),
      remove: (path) => removeStaged(folder, path),
    });
    const staging = queue;
    const source = blobByteSource(file);
    const parsed = await readArchiveStream(
      {
        // Waiting for pending file writes keeps memory to about one attachment.
        read: async (max) => {
          await staging.settled();
          return source.read(max);
        },
      },
      queue.area,
    );
    await queue.settled();
    await verifyStaged(parsed.files);
    return { status: 'ok', parsed };
  } catch (e) {
    // A failed read still closes the entry it was in, which queues one more write: let it finish
    // first, or it would recreate the folder after the removal and leave child data behind.
    await queue?.settled().catch(() => {});
    await removeNotLive();
    throw e;
  }
}

/**
 * Replaces ALL current data with the backup: one database transaction replaces the rows and flips
 * the attachments-folder pointer. If anything fails the transaction rolls back and the pointer is
 * put back, so existing data stays as it was. The old folder is deleted after the commit.
 */
export function applyBackup(repos: Repositories, parsed: ParsedBackup): BackupSummary {
  const storage = browserPointerStorage();
  if (!storage) {
    throw new BackupError(
      'This browser does not allow the app to keep its files. Nothing was changed.',
    );
  }
  const { data } = parsed;
  const swap = createFolderSwap(storage);
  try {
    repos.transaction((r) => {
      r.backup.replaceAll({
        children: data.children,
        services: data.services,
        sessions: data.sessions,
        contacts: data.contacts,
      });
      const restored = reminderFromBackup(data.settings, readReminderSettings(r));
      if (restored) writeReminderSettings(r, restored);
      swap.switchToStaged();
    });
  } catch (e) {
    swap.rollback();
    throw e;
  }
  discardStagedBackup(); // the replaced attachments folder is now the one that is not live
  try {
    repos.maintenance.compact();
  } catch {
    // The import already committed; compaction only removes leftovers from the file.
  }
  return summarizeBackup(data);
}

// ---------------------------------------------------------------------------------------------
// Safety copy before an import

/** Name of the second browser database that holds the copy while an import replaces the data. */
export const PRE_IMPORT_COPY_NAME = `pre-import-backup.${BACKUP_EXTENSION}.db`;

/**
 * Copies the current database into a second one in this browser (SQLite's online backup). Never
 * leaves the browser and is not gated by the plan. Never throws. Photos stay in their folder
 * until the import commits.
 */
export async function createPreImportCopy(
  repos: Repositories,
  _options: { appVersion: string; now?: Date },
): Promise<SafetyCopyStatus> {
  try {
    if (repos.child.list().length === 0) return 'no_data';
    deleteDatabaseSync(PRE_IMPORT_COPY_NAME);
    const copy = openDatabaseSync(PRE_IMPORT_COPY_NAME);
    try {
      backupDatabaseSync({ sourceDatabase: getRawDb(), destDatabase: copy });
    } finally {
      copy.closeSync();
    }
    return 'created';
  } catch {
    return 'failed';
  }
}

/** Removes the safety copy; it holds the child's records. Never throws. */
export function removePreImportCopy(): void {
  try {
    deleteDatabaseSync(PRE_IMPORT_COPY_NAME);
  } catch {
    // Best effort (it may not exist).
  }
}

/** Import with a safety copy; same contract as the phone version. */
export async function importWithSafetyCopy(
  repos: Repositories,
  parsed: ParsedBackup,
  options: {
    appVersion: string;
    continueWithoutCopy: (status: 'too_large' | 'failed') => Promise<boolean>;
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
  try {
    await verifyStaged(parsed.files);
    const summary = applyBackup(repos, parsed);
    if (status === 'created') removePreImportCopy();
    return summary;
  } catch (e) {
    // Like the phone, the safety copy stays so the records can be recovered; the staged files go.
    discardStagedBackup();
    throw e;
  }
}
