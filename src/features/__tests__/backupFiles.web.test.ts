/**
 * Browser backup file handling with an in-memory stand-in for the browser's private file storage.
 * Covers failure clean-up while staging an import and the start-up clean-up.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import { FOLDER_A, FOLDER_B, FOLDER_POINTER_KEY } from '@/lib/attachmentFolder';

type Folder = Map<string, Uint8Array>;
const mockDisk = new Map<string, Folder>();
const mockPointer = new Map<string, string>();
const mockDb = { opened: null as null | (() => void), paths: [] as string[] };
let mockPick: Blob | null = null;
let mockWriteError: Error | null = null;
let mockRemoveError: Error | null = null;

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

jest.mock('expo-notifications', () => ({ AndroidImportance: {} }));
const mockSqlite = { deleted: [] as string[] };
jest.mock('expo-sqlite', () => ({
  deleteDatabaseSync: (n: string) => void mockSqlite.deleted.push(n),
  openDatabaseSync: () => ({ closeSync: () => {} }),
  backupDatabaseSync: () => {},
}));
jest.mock('expo-document-picker', () => ({
  getDocumentAsync: async () =>
    mockPick
      ? { canceled: false, assets: [{ uri: 'blob:x', file: mockPick }] }
      : { canceled: true, assets: null },
}));
jest.mock('@/db/client.web', () => ({
  dbOpened: new Promise<void>((resolve) => {
    mockDb.opened = resolve;
  }),
  getRawDb: () => ({
    getAllSync: () => mockDb.paths.map((path) => ({ path })),
  }),
}));
jest.mock('@/lib/attachmentFolder', () => {
  const actual = jest.requireActual('@/lib/attachmentFolder');
  const storage = {
    getItem: (k: string) => mockPointer.get(k) ?? null,
    setItem: (k: string, v: string) => void mockPointer.set(k, v),
    removeItem: (k: string) => void mockPointer.delete(k),
  };
  return { ...actual, browserPointerStorage: () => storage };
});
jest.mock('@/lib/browserFiles.web', () => {
  const { liveFolder, browserPointerStorage } = jest.requireMock('@/lib/attachmentFolder');
  const notFound = () => Object.assign(new Error('not found'), { name: 'NotFoundError' });
  const handle = (name: string) => ({
    async getFileHandle(file: string, opts?: { create?: boolean }) {
      const folder = mockDisk.get(name);
      if (!folder || (!folder.has(file) && !opts?.create)) throw notFound();
      return {
        async createWritable() {
          let data = new Uint8Array(0);
          return {
            async write(blob: Blob) {
              await tick(5); // slower than a folder removal, like real storage
              if (mockWriteError) throw mockWriteError;
              data = new Uint8Array(await blob.arrayBuffer());
            },
            async close() {
              // Like the browser: closing commits the file, recreating its folder entry.
              if (!mockDisk.has(name)) mockDisk.set(name, new Map());
              mockDisk.get(name)!.set(file, data);
            },
            async abort() {},
          };
        },
      };
    },
    async removeEntry(file: string) {
      mockDisk.get(name)?.delete(file);
    },
  });
  return {
    currentFolder: () => liveFolder(browserPointerStorage()),
    existingFolderHandle: async (name: string) => (mockDisk.has(name) ? handle(name) : null),
    stagingFolderHandle: async (name: string) => {
      if (!mockDisk.has(name)) mockDisk.set(name, new Map());
      return handle(name);
    },
    removeFolder: async (name: string) => {
      if (mockRemoveError) throw mockRemoveError;
      mockDisk.delete(name);
    },
    readStoredFile: async () => null,
  };
});

// Loaded after the stand-ins above exist (a static import would be hoisted above them).
const { clearOldBackups, discardStagedBackup, importWithSafetyCopy, pickBackup } =
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('../backupFiles.web') as typeof import('../backupFiles.web');

const golden = new Uint8Array(readFileSync(join(__dirname, 'fixtures', 'golden.ieptracker')));

beforeAll(() => {
  Object.defineProperty(globalThis, 'navigator', {
    value: { storage: { estimate: async () => ({ quota: 1e12, usage: 0 }) } },
    configurable: true,
  });
});

beforeEach(() => {
  mockDisk.clear();
  mockPointer.clear();
  mockDb.paths = [];
  mockWriteError = null;
  mockRemoveError = null;
  mockSqlite.deleted = [];
  mockPick = null;
});

describe('pickBackup on web', () => {
  it('stages a phone backup into the folder that is not live', async () => {
    mockDisk.set(FOLDER_A, new Map([['old.jpg', new Uint8Array([1])]]));
    mockPick = new Blob([golden]);
    const res = await pickBackup();
    expect(res.status).toBe('ok');
    expect([...mockDisk.get(FOLDER_B)!.keys()].sort()).toEqual(['a.jpg', 'b.png']);
    expect([...mockDisk.get(FOLDER_A)!.keys()]).toEqual(['old.jpg']);
  });

  it('leaves no staged file behind when the file is cut off inside a photo', async () => {
    mockDisk.set(FOLDER_A, new Map([['old.jpg', new Uint8Array([1])]]));
    mockPick = new Blob([golden.subarray(0, 100)]);
    await expect(pickBackup()).rejects.toThrow('This file is not a Minutelle backup.');
    await tick(50);
    expect(mockDisk.has(FOLDER_B)).toBe(false);
    expect([...mockDisk.get(FOLDER_A)!.keys()]).toEqual(['old.jpg']);
    expect(mockPointer.size).toBe(0);
  });

  it('reports full browser storage with the neutral space message and cleans up', async () => {
    mockWriteError = new DOMException('full', 'QuotaExceededError');
    mockPick = new Blob([golden]);
    await expect(pickBackup()).rejects.toThrow(/not enough free space .* to import this backup/);
    await tick(50);
    expect(mockDisk.has(FOLDER_B)).toBe(false);
  });
});

describe('clearOldBackups on web', () => {
  // `dbOpened` is resolved once, in the last test: until then this tab "has not opened" the DB.
  it('leaves the folders alone until this tab has opened the database (second tab)', async () => {
    mockDisk.set(FOLDER_A, new Map([['a.jpg', new Uint8Array([1])]]));
    mockDisk.set(FOLDER_B, new Map([['staged.jpg', new Uint8Array([2])]]));
    clearOldBackups();
    await tick(20);
    expect(mockDisk.has(FOLDER_B)).toBe(true);
  });

  it('after opening, puts the pointer back on the folder the rows use, then removes the other', async () => {
    // Crash case: the pointer says B but the committed rows are the old ones, whose files are in A.
    mockPointer.set(FOLDER_POINTER_KEY, FOLDER_B);
    mockDisk.set(FOLDER_A, new Map([['a.jpg', new Uint8Array([1])]]));
    mockDisk.set(FOLDER_B, new Map([['new.jpg', new Uint8Array([2])]]));
    mockDb.paths = ['attachments/a.jpg'];
    clearOldBackups();
    mockDb.opened!();
    await tick(20);
    expect(mockPointer.has(FOLDER_POINTER_KEY)).toBe(false);
    expect(mockDisk.has(FOLDER_A)).toBe(true);
    expect(mockDisk.has(FOLDER_B)).toBe(false);
  });

  it('keeps the live folder when it holds the rows’ files and removes the other', async () => {
    mockPointer.set(FOLDER_POINTER_KEY, FOLDER_B);
    mockDisk.set(FOLDER_A, new Map([['a.jpg', new Uint8Array([1])]]));
    mockDisk.set(FOLDER_B, new Map([['a.jpg', new Uint8Array([2])]]));
    mockDb.paths = ['attachments/a.jpg'];
    clearOldBackups();
    await tick(20);
    expect(mockPointer.get(FOLDER_POINTER_KEY)).toBe(FOLDER_B);
    expect(mockDisk.has(FOLDER_A)).toBe(false);
    expect(mockDisk.has(FOLDER_B)).toBe(true);
  });
});

describe('staged folder clean-up queue on web', () => {
  it('still removes the folder after an earlier removal failed', async () => {
    mockDisk.set(FOLDER_B, new Map([['x.jpg', new Uint8Array([1])]]));
    mockRemoveError = new Error('boom');
    discardStagedBackup();
    await tick(10);
    mockRemoveError = null;
    discardStagedBackup();
    await tick(10);
    expect(mockDisk.has(FOLDER_B)).toBe(false);
  });
});

describe('importWithSafetyCopy on web', () => {
  const repos = { child: { list: () => [{ id: 1 }] } } as never;
  const options = { appVersion: '1', continueWithoutCopy: async () => true };

  it('discards staged files and keeps the safety copy when the import fails', async () => {
    mockDisk.set(FOLDER_B, new Map([['other.jpg', new Uint8Array([1])]]));
    const parsed = { data: {}, files: ['attachments/missing.jpg'] } as never;
    await expect(importWithSafetyCopy(repos, parsed, options)).rejects.toThrow(
      'no longer available',
    );
    await tick(10);
    expect(mockDisk.has(FOLDER_B)).toBe(false);
    // Only the pre-copy reset ran; the copy was not deleted after the failure.
    expect(mockSqlite.deleted).toHaveLength(1);
  });
});
