import type { StorageStatus } from './storageProblem';

/** Phones have no browser storage to check. */
export async function checkStorage(): Promise<StorageStatus> {
  return 'ok';
}

/** Phones keep data without asking. */
export async function requestPersistentStorage(): Promise<void> {}
