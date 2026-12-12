/**
 * Device wiring of safeMigrate, against an in-memory file system that mimics expo-file-system 58:
 * `copy` is async (Promise), `copySync`/`moveSync` are sync, and `moveSync` re-points the File.
 */
import { migrateWithSafetyCopy } from '../migrateWithSafetyCopy';

const mockFiles = new Map<string, string>();
const mockState = {
  lastApplied: 100 as number | null,
  migrateError: null as Error | null,
  unreadable: false,
  closed: false,
  checkpointBusy: 0,
  dbContentAtMigrate: '',
  migrateCalls: 0,
};

jest.mock('expo-file-system', () => {
  class File {
    uri: string;
    constructor(uri: string) {
      this.uri = uri;
    }
    get exists() {
      return mockFiles.has(this.uri);
    }
    delete() {
      if (!mockFiles.delete(this.uri)) throw new Error('missing');
    }
    copy(): Promise<void> {
      throw new Error('async copy must not be used here');
    }
    copySync(to: File) {
      if (mockFiles.has(to.uri)) throw new Error('destination exists');
      mockFiles.set(to.uri, mockFiles.get(this.uri)!);
    }
    moveSync(to: File) {
      if (mockFiles.has(to.uri)) throw new Error('destination exists');
      mockFiles.set(to.uri, mockFiles.get(this.uri)!);
      mockFiles.delete(this.uri);
      this.uri = to.uri;
    }
  }
  return { File };
});

const PATH = '/data/SQLite/iep-tracker.db';
const URI = `file://${PATH}`;

jest.mock('../client', () => {
  const raw = {
    databasePath: '/data/SQLite/iep-tracker.db',
    getFirstSync: (q: string) => {
      if (mockState.closed) throw new Error('closed');
      if (mockState.unreadable) throw new Error('file is not a database');
      if (q.includes('wal_checkpoint')) return { busy: mockState.checkpointBusy, log: 0 };
      const empty = mockFiles.get('file:///data/SQLite/iep-tracker.db') === 'empty';
      if (q.includes('sqlite_master'))
        return { n: empty || mockState.lastApplied === null ? 0 : 1 };
      return { created_at: mockState.lastApplied };
    },
  };
  return {
    db: {},
    getRawDb: () => raw,
    closeDb: () => {
      mockState.closed = true;
    },
    reopenDb: () => {
      mockState.closed = false;
    },
  };
});

jest.mock('drizzle-orm/expo-sqlite/migrator', () => ({
  migrate: async () => {
    mockState.migrateCalls++;
    await Promise.resolve();
    mockState.dbContentAtMigrate = mockFiles.get('file:///data/SQLite/iep-tracker.db') ?? '';
    mockFiles.set('file:///data/SQLite/iep-tracker.db', 'half-migrated');
    if (mockState.migrateError) throw mockState.migrateError;
    mockFiles.set('file:///data/SQLite/iep-tracker.db', 'migrated');
  },
}));

jest.mock('../../../drizzle/migrations', () => ({
  __esModule: true,
  default: { journal: { entries: [{ when: 100 }, { when: 200 }] }, migrations: {} },
}));

beforeEach(() => {
  mockFiles.clear();
  mockFiles.set(URI, 'original');
  Object.assign(mockState, {
    lastApplied: 100,
    migrateError: null,
    unreadable: false,
    closed: false,
    checkpointBusy: 0,
    dbContentAtMigrate: '',
    migrateCalls: 0,
  });
});

it('copies synchronously before migrating and removes the copy on success', async () => {
  await migrateWithSafetyCopy();
  expect(mockFiles.get(URI)).toBe('migrated');
  expect([...mockFiles.keys()]).toEqual([URI]);
});

it('puts the original back (dropping sidecars) and keeps the copy when migration fails', async () => {
  mockState.migrateError = new Error('boom');
  mockFiles.set(`${URI}-wal`, 'stale');
  mockFiles.set(`${URI}-journal`, 'stale');
  await expect(migrateWithSafetyCopy()).rejects.toThrow('boom');
  expect(mockFiles.get(URI)).toBe('original');
  expect(mockFiles.get(`${URI}.pre-migration`)).toBe('original');
  expect(mockFiles.has(`${URI}-wal`)).toBe(false);
  expect(mockFiles.has(`${URI}-journal`)).toBe(false);
  expect(mockFiles.has(`${URI}.restoring`)).toBe(false);
  expect(mockState.closed).toBe(false);

  // Next start: the copy is replaced and a successful run deletes it without touching the DB.
  mockState.migrateError = null;
  await migrateWithSafetyCopy();
  expect([...mockFiles.entries()]).toEqual([[URI, 'migrated']]);
});

it('restores the copy when the DB file was lost mid-restore (empty DB at next start)', async () => {
  mockFiles.set(URI, 'empty'); // expo-sqlite created a new, empty file at startup
  mockFiles.set(`${URI}.pre-migration`, 'original');
  await migrateWithSafetyCopy();
  expect(mockState.dbContentAtMigrate).toBe('original');
  expect([...mockFiles.entries()]).toEqual([[URI, 'migrated']]);
});

it('refuses to migrate (and keeps the DB) when the WAL checkpoint is incomplete', async () => {
  mockState.checkpointBusy = 1;
  await expect(migrateWithSafetyCopy()).rejects.toThrow('checkpoint');
  expect(mockState.migrateCalls).toBe(0);
  expect([...mockFiles.entries()]).toEqual([[URI, 'original']]);
});

it('fails without migrating or deleting anything when the DB is unreadable and has no copy', async () => {
  mockState.unreadable = true;
  await expect(migrateWithSafetyCopy()).rejects.toThrow('not a database');
  expect(mockState.migrateCalls).toBe(0);
});

it('runs one migration at a time when called twice', async () => {
  const [a, b] = [migrateWithSafetyCopy(), migrateWithSafetyCopy()];
  expect(a).toBe(b);
  await a;
  expect(mockState.migrateCalls).toBe(1);
});
