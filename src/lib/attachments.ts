import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

/** Attachments live in `<document directory>/attachments`; the DB stores only the relative path. */
const ATTACHMENT_DIR = 'attachments';

export type PickSource = 'library' | 'camera';
export type PickResult =
  { status: 'picked'; uri: string } | { status: 'canceled' } | { status: 'denied' };

/** Opens the photo library or camera. The returned uri is a temporary file; call saveAttachment to keep it. */
export async function pickImage(source: PickSource): Promise<PickResult> {
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    allowsEditing: false,
    quality: 0.8,
  };
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return { status: 'denied' };
  }
  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  const asset = result.canceled ? undefined : result.assets[0];
  return asset ? { status: 'picked', uri: asset.uri } : { status: 'canceled' };
}

function extensionOf(uri: string): string {
  const match = /\.([A-Za-z0-9]{1,5})(?:[?#].*)?$/.exec(uri);
  return match ? match[1].toLowerCase() : 'jpg';
}

/** True only for plain `attachments/<name>` paths, so a bad DB value can never point outside the folder. */
export function isSafeAttachmentPath(relativePath: string): boolean {
  return (
    // The name must start with a letter or digit, so `.` (the folder itself) and hidden files never match.
    new RegExp(`^${ATTACHMENT_DIR}/[A-Za-z0-9][A-Za-z0-9._-]*$`).test(relativePath) &&
    !relativePath.includes('..')
  );
}

/** Copies a picked file into the app's document folder; returns the relative path to store in the DB. */
export function saveAttachment(sourceUri: string): string {
  const dir = new Directory(Paths.document, ATTACHMENT_DIR);
  dir.create({ idempotent: true, intermediates: true });
  const name = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}.${extensionOf(sourceUri)}`;
  new File(sourceUri).copy(new File(dir, name));
  return `${ATTACHMENT_DIR}/${name}`;
}

/** Full file uri for a stored relative path, or null if the path is not a valid attachment path. */
export function resolveAttachmentUri(relativePath: string | null | undefined): string | null {
  if (!relativePath || !isSafeAttachmentPath(relativePath)) return null;
  return new File(Paths.document, relativePath).uri;
}

/** Deletes the stored file. Missing files and invalid paths are ignored; never throws. */
export function deleteAttachment(relativePath: string | null | undefined): void {
  if (!relativePath || !isSafeAttachmentPath(relativePath)) return;
  try {
    const file = new File(Paths.document, relativePath);
    if (file.exists) file.delete();
  } catch {
    // The record is already gone or changed; a leftover file is harmless.
  }
}

/** Wipes every stored attachment (used when all app data is deleted). Never throws. */
export function deleteAllAttachments(): void {
  try {
    const dir = new Directory(Paths.document, ATTACHMENT_DIR);
    if (dir.exists) dir.delete();
  } catch {
    // Best effort: leftover files are harmless once the records are gone.
  }
}

/** Edit state for one attachment field: what is stored now, and what the user chose in the form. */
export type AttachmentState = {
  /** Relative path currently stored (null when none or removed in the form). */
  path: string | null;
  /** Temporary picked file not yet copied into the app folder. */
  pendingUri: string | null;
};

export const attachmentFromPath = (path: string | null): AttachmentState => ({
  path,
  pendingUri: null,
});

/** The uri to preview in a thumbnail. */
export const previewUri = (a: AttachmentState): string | null =>
  a.pendingUri ?? resolveAttachmentUri(a.path);

/**
 * Turns the form state into the path to store. Copies a newly picked file in; the caller must
 * call `finalizeAttachment` after the DB write succeeds so the old file is removed only then.
 * If the DB write fails, call `deleteAttachment(next)` when `next !== state.path`.
 */
export function commitAttachment(state: AttachmentState): string | null {
  return state.pendingUri ? saveAttachment(state.pendingUri) : state.path;
}

/** Removes the previous file once the record no longer references it (replaced or removed). */
export function finalizeAttachment(previous: string | null, next: string | null): void {
  if (previous && previous !== next) deleteAttachment(previous);
}
