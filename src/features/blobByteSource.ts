import type { ByteSource } from './backup';

/** The part of a `Blob` / `File` that is used, so tests can pass any slice-able object. */
export type SliceableBlob = {
  size: number;
  slice(start: number, end: number): { arrayBuffer(): Promise<ArrayBuffer> };
};

/**
 * Reads a chosen file in slices, so a large backup is never loaded whole. Same contract as the
 * phone's byte source: `read(max)` returns at most `max` bytes and an empty array at the end.
 */
export function blobByteSource(blob: SliceableBlob): ByteSource {
  let at = 0;
  return {
    async read(max) {
      if (at >= blob.size || max <= 0) return new Uint8Array(0);
      const end = Math.min(blob.size, at + max);
      const bytes = new Uint8Array(await blob.slice(at, end).arrayBuffer());
      at = end;
      return bytes;
    },
  };
}
