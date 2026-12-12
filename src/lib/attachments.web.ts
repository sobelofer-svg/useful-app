import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';

import { ValidationError } from '@/db/validate';

import {
  ATTACHMENT_DIR,
  ATTACHMENT_JPEG_QUALITY,
  MAX_ATTACHMENT_SIDE,
  attachmentFromPath,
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

const NOT_A_PHOTO = 'This file could not be used as a photo. Choose a JPEG or PNG photo.';

/** Opens the browser's file chooser (library only; there is no camera button on web). */
export async function pickImage(_source: PickSource): Promise<PickResult> {
  let result: ImagePicker.ImagePickerResult;
  try {
    result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: false,
      quality: 1,
    });
  } catch (e) {
    // The picker rejects a non-image file with "Unsupported file type"; anything else is a real failure.
    if (e instanceof Error && /unsupported file type/i.test(e.message)) {
      throw new ValidationError('photo', NOT_A_PHOTO);
    }
    throw e;
  }
  const asset = result.canceled ? undefined : result.assets[0];
  return asset ? { status: 'picked', uri: asset.uri } : { status: 'canceled' };
}

/**
 * A chosen file above this is refused rather than decoded or stored (memory and storage safety).
 * The browser's file chooser does not enforce the image filter, so any file can arrive here.
 */
export const MAX_PICKED_BYTES = 30 * 1024 * 1024;


/**
 * Stores a picked photo in browser storage, downscaled and saved as JPEG. A file the browser
 * cannot decode (for example HEIC outside Safari, or a non-image), and very large files, are
 * refused with a ValidationError (shown as a form message) rather than stored undisplayable;
 * the original stays on the computer, so nothing is lost.
 */
export async function saveAttachment(sourceUri: string): Promise<string> {
  const original = await (await fetch(sourceUri)).blob();
  if (original.size === 0 || original.size > MAX_PICKED_BYTES) {
    throw new ValidationError('photo', NOT_A_PHOTO);
  }
  let stored: Blob;
  try {
    stored = await blobToJpeg(original, MAX_ATTACHMENT_SIDE, ATTACHMENT_JPEG_QUALITY);
  } catch {
    throw new ValidationError('photo', NOT_A_PHOTO);
  }
  const name = newAttachmentName('jpg', Date.now(), Math.random());
  try {
    await writeStoredFile(name, stored);
  } catch {
    await removeStoredFile(`${ATTACHMENT_DIR}/${name}`);
    throw new ValidationError(
      'photo',
      'Could not save the photo in this browser. The browser storage may be full.',
    );
  }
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

/**
 * Wipes every stored attachment (used when all app data is deleted). Never rejects. Returns the
 * promise so Delete all data can wait for it: a photo saved right after must not be removed.
 */
export function deleteAllAttachments(): Promise<void> {
  return removeAllStoredFiles().catch(() => {});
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
