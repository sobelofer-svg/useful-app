/** Limits and result type shared by the phone and web report photo loaders. */

/** Longest side of an embedded photo, in pixels. Photos are shown at about 140px in the PDF. */
export const MAX_PHOTO_SIDE = 600;
export const PHOTO_JPEG_QUALITY = 0.6;
/** A source file above this is left out rather than decoded (memory safety). */
export const MAX_SOURCE_BYTES = 30 * 1024 * 1024;
/** Total embedded photo data (base64 characters) per report. */
export const MAX_TOTAL_PHOTO_BASE64 = 6 * 1024 * 1024;

export type LoadedPhotos = {
  /** Base64 data URIs keyed by `ReportEntry.key`. */
  photos: Record<string, string>;
  /** Photos that exist on a record but were not embedded (too large, missing, unsupported). */
  omitted: number;
};
