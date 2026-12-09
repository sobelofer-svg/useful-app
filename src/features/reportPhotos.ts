import { File } from 'expo-file-system';

import { resolveAttachmentUri } from '@/lib/attachments';

import type { ReportEntry } from './reportData';

/** Images the print engines on both platforms can render. HEIC and others are skipped. */
const MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
};

/** One photo above this is left out so the PDF stays small enough to share. */
export const MAX_PHOTO_BYTES = 3 * 1024 * 1024;
/** Total embedded photo bytes per report. */
export const MAX_TOTAL_PHOTO_BYTES = 24 * 1024 * 1024;

export type LoadedPhotos = {
  /** Base64 data URIs keyed by `ReportEntry.key`. */
  photos: Record<string, string>;
  /** Photos that exist on a record but were not embedded (too large, missing, unsupported). */
  omitted: number;
};

/** Reads attached photos as data URIs, since WKWebView cannot load local file URLs when printing. */
export async function loadReportPhotos(entries: ReportEntry[]): Promise<LoadedPhotos> {
  const photos: Record<string, string> = {};
  let omitted = 0;
  let total = 0;
  for (const e of entries) {
    if (!e.photoPath) continue;
    try {
      const uri = resolveAttachmentUri(e.photoPath);
      const ext = /\.([A-Za-z0-9]+)$/.exec(e.photoPath)?.[1].toLowerCase() ?? '';
      const mime = MIME_BY_EXT[ext];
      if (!uri || !mime) {
        omitted += 1;
        continue;
      }
      const file = new File(uri);
      if (
        !file.exists ||
        file.size > MAX_PHOTO_BYTES ||
        total + file.size > MAX_TOTAL_PHOTO_BYTES
      ) {
        omitted += 1;
        continue;
      }
      total += file.size;
      photos[e.key] = `data:${mime};base64,${await file.base64()}`;
    } catch {
      omitted += 1;
    }
  }
  return { photos, omitted };
}
