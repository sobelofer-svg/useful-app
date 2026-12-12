/** Pure attachment helpers shared by the phone and web storage code. No I/O. */

/** Attachments live in `<document directory>/attachments` (a browser folder on web); the DB stores only the relative path. */
export const ATTACHMENT_DIR = 'attachments';

/** Longest side of a stored photo, in pixels. Keeps files (and backups) small. */
export const MAX_ATTACHMENT_SIDE = 1600;
export const ATTACHMENT_JPEG_QUALITY = 0.7;

export function extensionOf(uri: string): string {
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

/** The file name inside the attachments folder, or null for an invalid path. */
export function attachmentFileName(relativePath: string | null | undefined): string | null {
  if (!relativePath || !isSafeAttachmentPath(relativePath)) return null;
  return relativePath.slice(ATTACHMENT_DIR.length + 1);
}

/** Photo types kept as-is when the browser cannot re-encode them (by MIME type). */
const KEPT_PHOTO_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'image/avif': 'avif',
};

/**
 * Extension to keep an undecodable photo under, or null to refuse the file. Only plain photo
 * formats: never SVG (it can hold script) or non-image files.
 */
export function keptPhotoExtension(mimeType: string): string | null {
  return KEPT_PHOTO_TYPES[mimeType.toLowerCase().split(';')[0].trim()] ?? null;
}

/** A new unique file name like `lq3k9x-ab12cd34.jpg`. */
export function newAttachmentName(ext: string, now: number, random: number): string {
  return `${now.toString(36)}-${random.toString(36).slice(2, 10)}.${ext}`;
}

/** Size that fits `maxSide` on the longest side; never enlarges. */
export function fitWithin(width: number, height: number, maxSide: number) {
  const longest = Math.max(width, height);
  if (longest <= maxSide) return { width, height };
  const scale = maxSide / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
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
