import { Directory, File, Paths } from 'expo-file-system';

import { deleteAllAttachments } from '@/lib/attachments';
import { BACKUP_SUFFIX, RESTORING_SUFFIX } from '@/db/safetyFiles';
import { SETTING_KEYS, type Repositories } from '@/db/repositories';

import { deleteChildWithFiles } from './deleteCascade';
import { clearOldBackups, removePreImportCopy } from './backupFiles';
import { clearOldReports } from './exportReport';
import { cancelAllNotifications } from './reminders';
import { setScreenPrivacy } from './screenPrivacy';

/** Folders left by an interrupted backup import (see `createAttachmentStore`). */
const IMPORT_DIRS = ['attachments-import', 'attachments-old'] as const;
/**
 * Temporary folders Expo modules write into the cache: picked photos (expo-image-picker), picked
 * backup files (expo-document-picker), report thumbnails (expo-image-manipulator) and printed PDFs
 * (expo-print). They can hold copies of the child's photos and records.
 */
const MODULE_CACHE_DIRS = ['ImagePicker', 'DocumentPicker', 'ImageManipulator', 'Print'] as const;

/** Removes leftover copies of app content outside the database and attachments folder. Never throws. */
export function clearTempFiles(): void {
  const dirs = [
    ...IMPORT_DIRS.map((name) => new Directory(Paths.document, name)),
    ...MODULE_CACHE_DIRS.map((name) => new Directory(Paths.cache, name)),
  ];
  for (const dir of dirs) {
    try {
      if (dir.exists) dir.delete();
    } catch {
      // Best effort.
    }
  }
}

/**
 * Removes the migration safety copy and restore temp file next to the database; they hold full
 * copies of the data. Never throws.
 */
export function clearDbSafetyFiles(dbPath: string): void {
  const base = dbPath.startsWith('file://') ? dbPath : `file://${dbPath}`;
  for (const suffix of [BACKUP_SUFFIX, RESTORING_SUFFIX]) {
    try {
      const file = new File(`${base}${suffix}`);
      if (file.exists) file.delete();
    } catch {
      // Best effort.
    }
  }
}

export type DeleteAllDeps = {
  cancelNotifications: () => Promise<void>;
  deleteAttachments: () => void;
  clearReports: () => void | Promise<void>;
};

const defaultDeps: DeleteAllDeps = {
  cancelNotifications: cancelAllNotifications,
  deleteAttachments: deleteAllAttachments,
  clearReports: async () => {
    clearOldReports();
    clearOldBackups();
    removePreImportCopy();
    clearTempFiles();
    try {
      // Loaded on demand: importing the client opens the database.
      const { getRawDb } = await import('@/db/client');
      clearDbSafetyFiles(getRawDb().databasePath);
    } catch {
      // Database handle unavailable; nothing to locate.
    }
  },
};

/**
 * Erases everything the app stores: all DB rows (children cascade to
 * services, sessions and contacts; settings including consent), attachment files, cached
 * report PDFs, backups and temp copies. The database file is then compacted so deleted rows do not
 * remain in free pages. Notifications and files are removed only after the DB delete commits, so a failed delete leaves the reminder in place. A notification-cancel
 * failure does not stop the wipe. After this the app should show Welcome.
 */
export async function deleteAllData(
  repos: Repositories,
  deps: DeleteAllDeps = defaultDeps,
): Promise<void> {
  repos.transaction((r) => {
    for (const child of r.child.list()) deleteChildWithFiles(r, child.id, () => {});
    for (const key of SETTING_KEYS) r.setting.delete(key);
  });
  void setScreenPrivacy(false); // the lock setting is gone
  try {
    await deps.cancelNotifications();
  } catch {
    // Best effort; a stray reminder carries no data.
  }
  try {
    repos.maintenance.compact();
  } catch {
    // The rows are already deleted; compaction only removes leftovers from the file.
  }
  deps.deleteAttachments();
  await deps.clearReports();
}
