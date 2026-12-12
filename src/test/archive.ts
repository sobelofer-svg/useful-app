import {
  readArchiveStream,
  writeArchive,
  type BackupData,
  type StagingArea,
} from '@/features/backup';

/** In-memory helpers for tests of the streaming archive format. */

export const concat = (chunks: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
};

/** Builds archive bytes with the real writer; files not in `files` are treated as missing. */
export async function makeArchive(
  data: BackupData,
  files: ReadonlyMap<string, Uint8Array>,
): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  await writeArchive(
    data,
    [...files].map(([path, bytes]) => ({ path, read: () => Promise.resolve(bytes) })),
    (c) => chunks.push(c.slice()),
  );
  return concat(chunks);
}

/** Memory-backed staging area that records what was written, opened, and closed. */
export function memoryStaging() {
  const written = new Map<string, Uint8Array[]>();
  const log = { opened: 0, closed: 0 };
  const area: StagingArea = {
    open(path) {
      const parts: Uint8Array[] = [];
      written.set(path, parts);
      log.opened += 1;
      return { write: (c) => parts.push(c.slice()), close: () => (log.closed += 1) };
    },
    remove: (path) => void written.delete(path),
  };
  return { area, log, files: () => new Map([...written].map(([p, c]) => [p, concat(c)])) };
}

/** Reads archive bytes through the streaming reader, `chunk` bytes at a time. */
export async function readArchive(bytes: Uint8Array, chunk = 1000) {
  const staging = memoryStaging();
  let at = 0;
  const parsed = await readArchiveStream(
    {
      read: (max) => {
        const part = bytes.subarray(at, at + Math.min(max, chunk));
        at += part.length;
        return Promise.resolve(part);
      },
    },
    staging.area,
  );
  return { data: parsed.data, paths: parsed.files, files: staging.files(), staging };
}
