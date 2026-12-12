import { selectStorageStatus, type StorageStatus } from './storageProblem';

const LOCK_NAME = 'minutelle-database';
let holding = false;

async function hasFileSystem(): Promise<boolean> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage?.getDirectory) return false;
    await navigator.storage.getDirectory();
    return true;
  } catch {
    return false;
  }
}

/**
 * Takes a Web Lock that this tab holds for as long as it is open. A second tab cannot take it
 * and says so, instead of failing on the single-connection browser database.
 */
async function lockHeldElsewhere(): Promise<boolean> {
  if (holding) return false;
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  if (!locks) return false;
  return new Promise<boolean>((resolve) => {
    locks
      .request(LOCK_NAME, { ifAvailable: true }, (lock) => {
        if (!lock) {
          resolve(true);
          return undefined;
        }
        holding = true;
        resolve(false);
        return new Promise<void>(() => {}); // held until the tab closes
      })
      .catch(() => resolve(false));
  });
}

export async function checkStorage(): Promise<StorageStatus> {
  const fs = await hasFileSystem();
  if (!fs) return 'no-storage';
  return selectStorageStatus({ hasFileSystem: fs, lockHeldElsewhere: await lockHeldElsewhere() });
}

/** Asks the browser once to keep this site's data. Quiet: no prompt of ours, errors ignored. */
export async function requestPersistentStorage(): Promise<void> {
  try {
    if (await navigator.storage?.persisted?.()) return;
    await navigator.storage?.persist?.();
  } catch {
    // Not available or refused; the backup note covers this.
  }
}
