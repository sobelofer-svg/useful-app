import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';

import {
  ATTACHMENT_DIR,
  ATTACHMENT_JPEG_QUALITY,
  MAX_ATTACHMENT_SIDE,
  attachmentFromPath,
  extensionOf,
  isSafeAttachmentPath,
  newAttachmentName,
  type AttachmentState,
} from './attachmentPaths';
import {
  readStoredFile,
  removeAllStoredFiles,
  removeStoredFile,
  writeStoredFile,
} from './browserFiles.web';
import { blobToJpeg } from './imageCanvas.web';

/** Web version of attachments: files live in the browser's private file system (OPFS). */
export { attachmentFromPath, isSafeAttachmentPath, MAX_ATTACHMENT_SIDE, ATTACHMENT_JPEG_QUALITY };
export type { AttachmentState };

export type PickSource = 'library' | 'camera';
export type PickResult =
  { status: 'picked'; uri: string } | { status: 'canceled' } | { status: 'denied' };

/** Opens the browser's file chooser (library only; there is no camera button on web). */
export async function pickImage(_source: PickSource): Promise<PickResult> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: false,
    quality: 1,
  });
  const asset = result.canceled ? undefined : result.assets[0];
  return asset ? { status: 'picked', uri: asset.uri } : { status: 'canceled' };
}

/**
 * Stores a picked photo in browser storage, downscaled and saved as JPEG. If the browser cannot
 * decode it, the original bytes are kept so the user never loses a photo.
 */
export async function saveAttachment(sourceUri: string): Promise<string> {
  const original = await (await fetch(sourceUri)).blob();
  let stored: Blob = original;
  let ext = extensionOf(sourceUri);
  try {
    stored = await blobToJpeg(original, MAX_ATTACHMENT_SIDE, ATTACHMENT_JPEG_QUALITY);
    ext = 'jpg';
  } catch {
    if (!/^[a-z0-9]{1,5}$/.test(ext) || ext === 'jpeg') ext = 'jpg';
  }
  const name = newAttachmentName(ext, Date.now(), Math.random());
  await writeStoredFile(name, stored);
  return `${ATTACHMENT_DIR}/${name}`;
}

/** Phones resolve a path to a file uri synchronously; the browser cannot. Use `useAttachmentUri`. */
export function resolveAttachmentUri(_relativePath: string | null | undefined): string | null {
  return null;
}

/** Object URL for a stored photo, loaded from browser storage. Null while loading or if missing. */
export function useAttachmentUri(relativePath: string | null | undefined): string | null {
  const [loaded, setLoaded] = useState<{ path: string | null | undefined; uri: string } | null>(
    null,
  );
  useEffect(() => {
    let url: string | null = null;
    let cancelled = false;
    void readStoredFile(relativePath).then((blob) => {
      if (!blob || cancelled) return;
      url = URL.createObjectURL(blob);
      setLoaded({ path: relativePath, uri: url });
    });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [relativePath]);
  // Ignore a result that belongs to an earlier path.
  return loaded && loaded.path === relativePath ? loaded.uri : null;
}

/** Deletes the stored file. Missing files and invalid paths are ignored; never throws. */
export function deleteAttachment(relativePath: string | null | undefined): void {
  void removeStoredFile(relativePath).catch(() => {});
}

/** Wipes every stored attachment (used when all app data is deleted). Never throws. */
export function deleteAllAttachments(): void {
  void removeAllStoredFiles().catch(() => {});
}

/** The uri to preview in a thumbnail (only a newly picked file; stored ones use the hook). */
export const previewUri = (a: AttachmentState): string | null => a.pendingUri;

/** Copies a newly picked file into browser storage; see the phone version for the contract. */
export async function commitAttachment(state: AttachmentState): Promise<string | null> {
  return state.pendingUri ? saveAttachment(state.pendingUri) : state.path;
}

/** Removes the previous file once the record no longer references it (replaced or removed). */
export function finalizeAttachment(previous: string | null, next: string | null): void {
  if (previous && previous !== next) deleteAttachment(previous);
}
