import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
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

/** Longest side of a stored photo, in pixels. Keeps files (and backups) small. */
export const MAX_ATTACHMENT_SIDE = 1600;
export const ATTACHMENT_JPEG_QUALITY = 0.7;

/** Downscales and re-encodes as JPEG into a temp file; returns its uri. */
async function downscaleToJpeg(sourceUri: string): Promise<string> {
  const context = ImageManipulator.manipulate(sourceUri);
  try {
    const original = await context.renderAsync();
    let ref = original;
    if (Math.max(original.width, original.height) > MAX_ATTACHMENT_SIDE) {
      const landscape = original.width >= original.height;
      ref = await context
        .resize(landscape ? { width: MAX_ATTACHMENT_SIDE } : { height: MAX_ATTACHMENT_SIDE })
        .renderAsync();
    }
    const saved = await ref.saveAsync({
      format: SaveFormat.JPEG,
      compress: ATTACHMENT_JPEG_QUALITY,
    });
    return saved.uri;
  } finally {
    context.release();
  }
}

/**
 * Stores a picked photo in the app's document folder, downscaled to MAX_ATTACHMENT_SIDE and saved
 * as JPEG. If the image cannot be processed, the original file is copied unchanged so the user
 * never loses a photo. Returns the relative path to store in the DB.
 */
export async function saveAttachment(sourceUri: string): Promise<string> {
  const dir = new Directory(Paths.document, ATTACHMENT_DIR);
  dir.create({ idempotent: true, intermediates: true });
  const base = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  let processedUri: string | null = null;
  try {
    processedUri = await downscaleToJpeg(sourceUri);
  } catch {
    processedUri = null;
  }
  const name = `${base}.${processedUri ? 'jpg' : extensionOf(sourceUri)}`;
  // `copy` is async in expo-file-system 58: the source must not be deleted before it resolves.
  await new File(processedUri ?? sourceUri).copy(new File(dir, name));
  if (processedUri) {
    try {
      new File(processedUri).delete();
    } catch {
      // Cache copy; the system clears it.
    }
  }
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
export async function commitAttachment(state: AttachmentState): Promise<string | null> {
  return state.pendingUri ? saveAttachment(state.pendingUri) : state.path;
}

/** Removes the previous file once the record no longer references it (replaced or removed). */
export function finalizeAttachment(previous: string | null, next: string | null): void {
  if (previous && previous !== next) deleteAttachment(previous);
}
