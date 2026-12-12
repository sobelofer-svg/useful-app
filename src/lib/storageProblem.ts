/** Why the browser database cannot be used, if it cannot. Pure so the wording is easy to test. */
export type StorageStatus = 'ok' | 'other-tab' | 'no-storage';

export type StorageProblemMessage = { title: string; message: string };

export const OTHER_TAB_MESSAGE: StorageProblemMessage = {
  title: 'Minutelle is open in another tab',
  message: 'Minutelle is open in another tab. Close the other tab, then reload this one.',
};

export const NO_STORAGE_MESSAGE: StorageProblemMessage = {
  title: 'Cannot save data here',
  message:
    "This browser can't save data here. A private window or a browser setting may be blocking storage. Try a regular window.",
};

/** The message for a storage status, or null when the app can open normally. */
export function storageProblemMessage(status: StorageStatus): StorageProblemMessage | null {
  if (status === 'other-tab') return OTHER_TAB_MESSAGE;
  if (status === 'no-storage') return NO_STORAGE_MESSAGE;
  return null;
}

/** Decides the status from what the browser offers. A missing file system beats the tab lock. */
export function selectStorageStatus(input: {
  hasFileSystem: boolean;
  lockHeldElsewhere: boolean;
}): StorageStatus {
  if (!input.hasFileSystem) return 'no-storage';
  return input.lockHeldElsewhere ? 'other-tab' : 'ok';
}

export const BROWSER_CLEARING_NOTE =
  'Browsers can clear saved site data. Export a backup now and then.';
