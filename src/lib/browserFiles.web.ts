/**
 * Browser storage for attachment files: the origin private file system (OPFS), under the same
 * `attachments/<name>` paths the phone uses. Files never leave this browser.
 */
import {
  ALL_FOLDERS,
  FOLDER_POINTER_KEY,
  browserPointerStorage,
  liveFolder,
} from './attachmentFolder';
import { attachmentFileName } from './attachmentPaths';

/** The folder the pointer names (an import switches it; see `attachmentFolder.ts`). */
export const currentFolder = () => liveFolder(browserPointerStorage());

async function folderHandle(
  name: string,
  create: boolean,
): Promise<FileSystemDirectoryHandle | null> {
  try {
    const root = await navigator.storage.getDirectory();
    return await root.getDirectoryHandle(name, { create });
  } catch (e) {
    if (!create && e instanceof DOMException && e.name === 'NotFoundError') return null;
    throw e;
  }
}

const attachmentsDir = (create: boolean) => folderHandle(currentFolder(), create);

/** Folder handle for staging an import; created empty-or-existing. */
export const stagingFolderHandle = (name: string) => folderHandle(name, true);
/** Folder handle for reading, or null when it does not exist. */
export const existingFolderHandle = (name: string) => folderHandle(name, false);

/** Removes one whole folder. Never rejects. */
export async function removeFolder(name: string): Promise<void> {
  try {
    const root = await navigator.storage.getDirectory();
    await root.removeEntry(name, { recursive: true });
  } catch {
    // Not there.
  }
}

export async function writeStoredFile(name: string, blob: Blob): Promise<void> {
  const dir = await attachmentsDir(true);
  const handle = await dir!.getFileHandle(name, { create: true });
  const writable = await handle.createWritable();
  try {
    await writable.write(blob);
  } finally {
    await writable.close();
  }
}

/** The stored file, or null when the path is invalid or the file is missing. */
export async function readStoredFile(
  relativePath: string | null | undefined,
): Promise<Blob | null> {
  const name = attachmentFileName(relativePath);
  if (!name) return null;
  try {
    const dir = await attachmentsDir(false);
    if (!dir) return null;
    return await (await dir.getFileHandle(name)).getFile();
  } catch {
    return null;
  }
}

export async function removeStoredFile(relativePath: string | null | undefined): Promise<void> {
  const name = attachmentFileName(relativePath);
  if (!name) return;
  try {
    const dir = await attachmentsDir(false);
    await dir?.removeEntry(name);
  } catch {
    // Already gone.
  }
}

export async function removeAllStoredFiles(): Promise<void> {
  try {
    const root = await navigator.storage.getDirectory();
    for (const dir of [...ALL_FOLDERS, 'attachments-old']) {
      try {
        await root.removeEntry(dir, { recursive: true });
      } catch {
        // Not there.
      }
    }
    try {
      browserPointerStorage()?.removeItem(FOLDER_POINTER_KEY);
    } catch {
      // Storage unavailable: the default folder is used.
    }
  } catch {
    // Storage unavailable: nothing was stored.
  }
}
