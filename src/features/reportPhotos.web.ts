import { readStoredFile } from '@/lib/browserFiles.web';
import { blobToJpeg } from '@/lib/imageCanvas.web';

import {
  MAX_PHOTO_SIDE,
  MAX_SOURCE_BYTES,
  MAX_TOTAL_PHOTO_BASE64,
  PHOTO_JPEG_QUALITY,
  type LoadedPhotos,
} from './reportPhotoLimits';
import type { ReportEntry } from './reportData';

export { MAX_PHOTO_SIDE, MAX_SOURCE_BYTES, MAX_TOTAL_PHOTO_BASE64, PHOTO_JPEG_QUALITY };
export type { LoadedPhotos };

function blobToDataUri(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** Reads attached photos from browser storage as small JPEG data URIs for the print document. */
export async function loadReportPhotos(entries: ReportEntry[]): Promise<LoadedPhotos> {
  const photos: Record<string, string> = {};
  let omitted = 0;
  let total = 0;
  for (const e of entries) {
    if (!e.photoPath) continue;
    try {
      const file = await readStoredFile(e.photoPath);
      if (!file || file.size > MAX_SOURCE_BYTES) {
        omitted += 1;
        continue;
      }
      const small = await blobToJpeg(file, MAX_PHOTO_SIDE, PHOTO_JPEG_QUALITY);
      const uri = await blobToDataUri(small);
      if (total + uri.length > MAX_TOTAL_PHOTO_BASE64) {
        omitted += 1;
        continue;
      }
      total += uri.length;
      photos[e.key] = uri;
    } catch {
      omitted += 1;
    }
  }
  return { photos, omitted };
}
