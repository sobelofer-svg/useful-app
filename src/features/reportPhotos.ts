import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { resolveAttachmentUri } from '@/lib/attachments';

import type { ReportEntry } from './reportData';

/** Formats the image manipulator can decode. HEIC/HEIF are included: output is always JPEG. */
const SUPPORTED_EXT = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic', 'heif']);

/** Longest side of an embedded photo, in pixels. Photos are shown at about 140px in the PDF. */
export const MAX_PHOTO_SIDE = 600;
export const PHOTO_JPEG_QUALITY = 0.6;
/** A source file above this is left out rather than decoded (memory safety). */
export const MAX_SOURCE_BYTES = 30 * 1024 * 1024;
/** Total embedded photo data (base64 characters) per report. */
export const MAX_TOTAL_PHOTO_BASE64 = 6 * 1024 * 1024;

/** Downscales to MAX_PHOTO_SIDE and re-encodes as JPEG (which also converts HEIC). */
async function toSmallJpegBase64(uri: string): Promise<string | null> {
  const context = ImageManipulator.manipulate(uri);
  try {
    const original = await context.renderAsync();
    const longest = Math.max(original.width, original.height);
    let ref = original;
    if (longest > MAX_PHOTO_SIDE) {
      const landscape = original.width >= original.height;
      ref = await context
        .resize(landscape ? { width: MAX_PHOTO_SIDE } : { height: MAX_PHOTO_SIDE })
        .renderAsync();
    }
    const saved = await ref.saveAsync({
      format: SaveFormat.JPEG,
      compress: PHOTO_JPEG_QUALITY,
      base64: true,
    });
    return saved.base64 ?? null;
  } finally {
    context.release();
  }
}

export type LoadedPhotos = {
  /** Base64 data URIs keyed by `ReportEntry.key`. */
  photos: Record<string, string>;
  /** Photos that exist on a record but were not embedded (too large, missing, unsupported). */
  omitted: number;
};

/** Reads attached photos as small JPEG data URIs, since WKWebView cannot load local file URLs when printing. */
export async function loadReportPhotos(entries: ReportEntry[]): Promise<LoadedPhotos> {
  const photos: Record<string, string> = {};
  let omitted = 0;
  let total = 0;
  for (const e of entries) {
    if (!e.photoPath) continue;
    try {
      const uri = resolveAttachmentUri(e.photoPath);
      const ext = /\.([A-Za-z0-9]+)$/.exec(e.photoPath)?.[1].toLowerCase() ?? '';
      if (!uri || !SUPPORTED_EXT.has(ext)) {
        omitted += 1;
        continue;
      }
      const file = new File(uri);
      if (!file.exists || file.size > MAX_SOURCE_BYTES) {
        omitted += 1;
        continue;
      }
      const base64 = await toSmallJpegBase64(uri);
      if (!base64 || total + base64.length > MAX_TOTAL_PHOTO_BASE64) {
        omitted += 1;
        continue;
      }
      total += base64.length;
      photos[e.key] = `data:image/jpeg;base64,${base64}`;
    } catch {
      omitted += 1;
    }
  }
  return { photos, omitted };
}
