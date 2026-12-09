import { loadReportPhotos, MAX_PHOTO_BYTES } from '../reportPhotos';
import type { ReportEntry } from '../reportData';

const files: Record<string, { size: number; exists: boolean }> = {};

jest.mock('expo-file-system', () => {
  const join = (...parts: unknown[]) =>
    parts.map((p) => (typeof p === 'string' ? p : (p as { uri: string }).uri)).join('/');
  class File {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = join(...parts);
    }
    get exists() {
      return files[this.uri]?.exists ?? false;
    }
    get size() {
      return files[this.uri]?.size ?? 0;
    }
    async base64() {
      return 'QUJD';
    }
  }
  return { File, Directory: File, Paths: { document: { uri: 'doc' } } };
});

const entry = (key: string, photoPath: string | null): ReportEntry => ({
  kind: 'contact',
  key,
  date: '2026-10-01',
  typeLabel: 'Email',
  person: null,
  note: 'n',
  photoPath,
});

it('embeds supported photos and counts the ones left out', async () => {
  files['doc/attachments/a.jpg'] = { size: 100, exists: true };
  files['doc/attachments/big.jpg'] = { size: MAX_PHOTO_BYTES + 1, exists: true };
  files['doc/attachments/gone.png'] = { size: 0, exists: false };
  files['doc/attachments/x.heic'] = { size: 10, exists: true };
  const out = await loadReportPhotos([
    entry('c1', 'attachments/a.jpg'),
    entry('c2', 'attachments/big.jpg'),
    entry('c3', 'attachments/gone.png'),
    entry('c4', 'attachments/x.heic'),
    entry('c5', '../escape.jpg'),
    entry('c6', null),
  ]);
  expect(out.photos).toEqual({ c1: 'data:image/jpeg;base64,QUJD' });
  expect(out.omitted).toBe(4);
});
