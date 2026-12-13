import { deleteAllAttachments } from '@/lib/attachments';
import { SETTING_KEYS, type Repositories } from '@/db/repositories';

import { deleteChildWithFiles } from './deleteCascade';
import { clearOldBackups, removePreImportCopy } from './backupFiles';
import { clearOldReports } from './exportReport';
import { cancelAllNotifications } from './reminders';
import { setScreenPrivacy } from './screenPrivacy';
import { clearDbSafetyFiles, clearTempFiles } from './tempFiles';

export { clearDbSafetyFiles, clearTempFiles };

export type DeleteAllDeps = {
  cancelNotifications: () => Promise<void>;
  /** Web storage is async; the wipe waits for it so new files saved right after are not removed. */
  deleteAttachments: () => void | Promise<void>;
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
  await deps.deleteAttachments();
  await deps.clearReports();
}
