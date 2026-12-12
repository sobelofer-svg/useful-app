import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { resolveAttachmentUri } from '@/lib/attachments';

import type { ReportEntry } from './reportData';
import {
  MAX_PHOTO_SIDE,
  MAX_SOURCE_BYTES,
  MAX_TOTAL_PHOTO_BASE64,
  PHOTO_JPEG_QUALITY,
  type LoadedPhotos,
} from './reportPhotoLimits';

export { MAX_PHOTO_SIDE, MAX_SOURCE_BYTES, MAX_TOTAL_PHOTO_BASE64, PHOTO_JPEG_QUALITY };
export type { LoadedPhotos };

/** Formats the image manipulator can decode. HEIC/HEIF are included: output is always JPEG. */
const SUPPORTED_EXT = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic', 'heif']);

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
