import {
  loadReportPhotos,
  MAX_PHOTO_SIDE,
  MAX_SOURCE_BYTES,
  MAX_TOTAL_PHOTO_BASE64,
  PHOTO_JPEG_QUALITY,
} from '../reportPhotos';
import type { ReportEntry } from '../reportData';

const mockManip: {
  dims: { width: number; height: number };
  base64: string;
  fail: boolean;
  resizes: unknown[];
  saves: unknown[];
} = { dims: { width: 4000, height: 3000 }, base64: 'QUJD', fail: false, resizes: [], saves: [] };

jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: {
    manipulate: () => {
      let dims = { ...mockManip.dims };
      const ctx = {
        resize: (size: { width?: number; height?: number }) => {
          mockManip.resizes.push(size);
          dims = size.width ? { width: size.width, height: 1 } : { width: 1, height: size.height! };
          return ctx;
        },
        renderAsync: async () => {
          if (mockManip.fail) throw new Error('decode');
          return {
            ...dims,
            saveAsync: async (o: unknown) => {
              mockManip.saves.push(o);
              return { base64: mockManip.base64 };
            },
          };
        },
        release: () => {},
      };
      return ctx;
    },
  },
}));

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

beforeEach(() => {
  mockManip.dims = { width: 4000, height: 3000 };
  mockManip.base64 = 'QUJD';
  mockManip.fail = false;
  mockManip.resizes = [];
  mockManip.saves = [];
});

it('downscales to JPEG, converts HEIC and counts the ones left out', async () => {
  files['doc/attachments/a.jpg'] = { size: 100, exists: true };
  files['doc/attachments/big.jpg'] = { size: MAX_SOURCE_BYTES + 1, exists: true };
  files['doc/attachments/gone.png'] = { size: 0, exists: false };
  files['doc/attachments/x.heic'] = { size: 10, exists: true };
  files['doc/attachments/y.tiff'] = { size: 10, exists: true };
  const out = await loadReportPhotos([
    entry('c1', 'attachments/a.jpg'),
    entry('c2', 'attachments/big.jpg'),
    entry('c3', 'attachments/gone.png'),
    entry('c4', 'attachments/x.heic'),
    entry('c5', '../escape.jpg'),
    entry('c6', null),
    entry('c7', 'attachments/y.tiff'),
  ]);
  expect(Object.keys(out.photos)).toEqual(['c1', 'c4']);
  expect(out.photos.c1).toBe('data:image/jpeg;base64,QUJD');
  expect(out.omitted).toBe(4);
  expect(mockManip.resizes[0]).toEqual({ width: MAX_PHOTO_SIDE });
  expect(mockManip.saves[0]).toEqual({
    format: 'jpeg',
    compress: PHOTO_JPEG_QUALITY,
    base64: true,
  });
});

it('resizes portrait photos by height and leaves small ones alone', async () => {
  files['doc/attachments/p.jpg'] = { size: 100, exists: true };
  mockManip.dims = { width: 3000, height: 4000 };
  await loadReportPhotos([entry('c1', 'attachments/p.jpg')]);
  expect(mockManip.resizes).toEqual([{ height: MAX_PHOTO_SIDE }]);
  mockManip.resizes = [];
  mockManip.dims = { width: 500, height: 400 };
  await loadReportPhotos([entry('c1', 'attachments/p.jpg')]);
  expect(mockManip.resizes).toEqual([]);
});

it('stops embedding once the total base64 cap would be exceeded', async () => {
  files['doc/attachments/a.jpg'] = { size: 100, exists: true };
  mockManip.base64 = 'A'.repeat(MAX_TOTAL_PHOTO_BASE64 / 2 + 1);
  const out = await loadReportPhotos([
    entry('c1', 'attachments/a.jpg'),
    entry('c2', 'attachments/a.jpg'),
  ]);
  expect(Object.keys(out.photos)).toEqual(['c1']);
  expect(out.omitted).toBe(1);
});

it('omits a photo that cannot be decoded', async () => {
  files['doc/attachments/a.jpg'] = { size: 100, exists: true };
  mockManip.fail = true;
  const out = await loadReportPhotos([entry('c1', 'attachments/a.jpg')]);
  expect(out).toEqual({ photos: {}, omitted: 1 });
});
