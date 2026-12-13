/** @jest-environment node */
import { existsSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';

import { concat, memoryStaging } from '@/test/archive';

import { buildBackupData, readArchiveStream, writeArchive, type BackupData } from '../backup';
import { blobByteSource } from '../blobByteSource';

jest.mock('expo-file-system', () => ({ Directory: class {}, File: class {}, Paths: {} }));
jest.mock('expo-image-picker', () => ({}));

/**
 * The golden file is a backup as the phone writes it (same `writeArchive`). The web version must
 * read it and must produce identical bytes for identical data. To regenerate on purpose (only when
 * the format itself changes): `GOLDEN_UPDATE=1 npx jest backupGolden`.
 */
const FIXTURE = join(__dirname, 'fixtures', 'golden.ieptracker');

const photoA = Uint8Array.from({ length: 300 }, (_, i) => (i * 7) % 251);
const photoB = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3]);
export const goldenFiles = new Map<string, Uint8Array>([
  ['attachments/a.jpg', photoA],
  ['attachments/b.png', photoB],
]);

function goldenData(): BackupData {
  const ts = '2026-09-05T12:00:00.000Z';
  return buildBackupData(
    {
      children: [
        {
          id: 1,
          name: 'Sam',
          iepStartDate: '2026-09-01',
          iepEndDate: '2027-08-31',
          createdAt: ts,
        },
      ],
      services: [
        {
          id: 1,
          childId: 1,
          name: 'Speech',
          minutesRequired: 30,
          frequency: 'week',
          provider: 'Ms. Lee',
          setting: null,
          startDate: '2026-09-01',
          endDate: null,
          archived: false,
          sortOrder: 0,
        },
      ],
      sessions: [
        {
          id: 1,
          serviceId: 1,
          date: '2026-09-02',
          status: 'delivered',
          minutes: 30,
          note: 'Went well',
          photoPath: 'attachments/a.jpg',
          createdAt: ts,
          updatedAt: ts,
        },
      ],
      contacts: [
        {
          id: 1,
          childId: 1,
          date: '2026-09-04',
          type: 'email',
          person: null,
          note: 'Asked about OT',
          attachmentPath: 'attachments/b.png',
          createdAt: ts,
          updatedAt: ts,
        },
      ],
      settings: { consentAcceptedAt: '2026-09-01T00:00:00.000Z' },
    },
    { exportedAt: '2026-12-09T10:00:00.000Z', appVersion: '1.0.0' },
  );
}

async function write(): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  await writeArchive(
    goldenData(),
    [...goldenFiles].map(([path, bytes]) => ({ path, read: () => Promise.resolve(bytes) })),
    (c) => chunks.push(c.slice()),
  );
  return concat(chunks);
}

/** The phone's reader path: a plain byte array handed out in slices. */
const arraySource = (bytes: Uint8Array) => {
  let at = 0;
  return {
    read: (max: number) => {
      const part = bytes.subarray(at, at + max);
      at += part.length;
      return Promise.resolve(part);
    },
  };
};

describe('golden backup file', () => {
  it('is reproduced byte for byte by writeArchive', async () => {
    const bytes = await write();
    if (process.env.GOLDEN_UPDATE === '1' || !existsSync(FIXTURE)) writeFileSync(FIXTURE, bytes);
    const golden = new Uint8Array(readFileSync(FIXTURE));
    expect(bytes.length).toBe(golden.length);
    expect(Buffer.from(bytes).equals(Buffer.from(golden))).toBe(true);
  });

  it.each([1000, 64, 1024 * 1024])(
    'blobByteSource reads it identically to the phone reader path (slice %i)',
    async (slice) => {
      const golden = new Uint8Array(readFileSync(FIXTURE));
      const viaArray = memoryStaging();
      const a = await readArchiveStream(arraySource(golden), viaArray.area);

      const viaBlob = memoryStaging();
      const blob = new Blob([golden]);
      const source = blobByteSource(blob);
      const b = await readArchiveStream(
        { read: (max) => source.read(Math.min(max, slice)) },
        viaBlob.area,
      );

      expect(b.data).toEqual(a.data);
      expect(b.data).toEqual(goldenData());
      expect(b.files).toEqual(a.files);
      expect([...viaBlob.files()]).toEqual([...viaArray.files()]);
      expect([...viaBlob.files().get('attachments/a.jpg')!]).toEqual([...photoA]);
    },
  );
});
