/**
 * Browser storage for attachment files: the origin private file system (OPFS), under the same
 * `attachments/<name>` paths the phone uses. Files never leave this browser.
 */
import { ATTACHMENT_DIR, attachmentFileName } from './attachmentPaths';

async function attachmentsDir(create: boolean): Promise<FileSystemDirectoryHandle | null> {
  try {
    const root = await navigator.storage.getDirectory();
    return await root.getDirectoryHandle(ATTACHMENT_DIR, { create });
  } catch (e) {
    if (!create && e instanceof DOMException && e.name === 'NotFoundError') return null;
    throw e;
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
    for (const dir of [ATTACHMENT_DIR, 'attachments-import', 'attachments-old']) {
      try {
        await root.removeEntry(dir, { recursive: true });
      } catch {
        // Not there.
      }
    }
  } catch {
    // Storage unavailable: nothing was stored.
  }
}
