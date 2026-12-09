import { deleteAllAttachments } from '@/lib/attachments';
import { SETTING_KEYS, type Repositories } from '@/db/repositories';

import { deleteChildWithFiles } from './deleteCascade';
import { clearOldBackups } from './backupFiles';
import { clearOldReports } from './exportReport';
import { cancelAllNotifications } from './reminders';

export type DeleteAllDeps = {
  cancelNotifications: () => Promise<void>;
  deleteAttachments: () => void;
  clearReports: () => void;
};

const defaultDeps: DeleteAllDeps = {
  cancelNotifications: cancelAllNotifications,
  deleteAttachments: deleteAllAttachments,
  clearReports: () => {
    clearOldReports();
    clearOldBackups();
  },
};

/**
 * Erases everything the app stores: scheduled reminders, all DB rows (children cascade to
 * services, sessions and contacts; settings including consent), attachment files and cached
 * report PDFs. Files are removed only after the DB delete commits. A notification-cancel failure
 * does not stop the wipe. After this the app should show Welcome.
 */
export async function deleteAllData(
  repos: Repositories,
  deps: DeleteAllDeps = defaultDeps,
): Promise<void> {
  try {
    await deps.cancelNotifications();
  } catch {
    // Best effort; a stray reminder carries no data.
  }
  repos.transaction((r) => {
    for (const child of r.child.list()) deleteChildWithFiles(r, child.id, () => {});
    for (const key of SETTING_KEYS) r.setting.delete(key);
  });
  deps.deleteAttachments();
  deps.clearReports();
}
