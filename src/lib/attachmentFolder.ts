/**
 * Which browser folder currently holds the attachment files (web only, but pure so it is tested).
 * Browsers cannot rename a directory, so an import fills the other folder and then flips this
 * pointer inside the database transaction. Paths stored in the database never change
 * (`attachments/<name>`); only the physical folder behind them does.
 */

/** Default folder, also the phone's live folder name. */
export const FOLDER_A = 'attachments';
/** Where an import is staged; after a swap it becomes the live folder. */
export const FOLDER_B = 'attachments-import';
export const ALL_FOLDERS: readonly string[] = [FOLDER_A, FOLDER_B];
export const FOLDER_POINTER_KEY = 'minutelle.attachmentsFolder';

/** The part of `localStorage` used here. */
export type PointerStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** The folder in use. Anything missing, unknown or unreadable means the default. */
export function liveFolder(storage: PointerStorage | null): string {
  try {
    return storage?.getItem(FOLDER_POINTER_KEY) === FOLDER_B ? FOLDER_B : FOLDER_A;
  } catch {
    return FOLDER_A;
  }
}

/** The folder an import is staged into: the one that is not live. */
export const stagingFolder = (live: string): string => (live === FOLDER_B ? FOLDER_A : FOLDER_B);

export function setLiveFolder(storage: PointerStorage, folder: string): void {
  if (folder === FOLDER_A) storage.removeItem(FOLDER_POINTER_KEY);
  else storage.setItem(FOLDER_POINTER_KEY, folder);
}

/** `localStorage` when the browser allows it, else null (the default folder is then used). */
export function browserPointerStorage(): PointerStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export type FolderSwap = {
  /** Folder that will be live after `switchToStaged`. */
  staged: string;
  /** Points at the staged folder. Synchronous and throws if the pointer cannot be written. */
  switchToStaged(): void;
  /** Points back at the previous folder. Never throws. */
  rollback(): void;
  /** Folder to delete once the data is committed (the previous live one). */
  previous: string;
};

/** Pointer flip for one import; `switchToStaged` is called inside the database transaction. */
export function createFolderSwap(storage: PointerStorage): FolderSwap {
  const previous = liveFolder(storage);
  const staged = stagingFolder(previous);
  return {
    previous,
    staged,
    switchToStaged() {
      setLiveFolder(storage, staged);
      if (liveFolder(storage) !== staged)
        throw new Error('Could not switch the attachments folder');
    },
    rollback() {
      try {
        setLiveFolder(storage, previous);
      } catch {
        // Best effort; the database was not changed.
      }
    },
  };
}

/**
 * The folder that should be live, given how many of the files the database references are in
 * each folder. The pointer (localStorage) and the rows (SQLite) are two stores, so a browser crash
 * in the middle of an import can leave one updated and not the other. The committed rows decide:
 * when the other folder holds more of their files, the pointer is wrong and is put back, so the
 * start-up clean-up never deletes the folder the data uses.
 */
export function folderForRows(live: string, liveHits: number, otherHits: number): string {
  return otherHits > liveHits ? stagingFolder(live) : live;
}
