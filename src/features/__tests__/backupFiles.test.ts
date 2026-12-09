import { Directory, File, Paths } from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';

import { makeRepos } from '@/test/makeRepos';

import {
  BackupError,
  buildBackupData,
  createArchive,
  readArchive,
  type BackupData,
} from '../backup';
import {
  applyBackup,
  clearOldBackups,
  createAttachmentStore,
  exportBackup,
  pickBackup,
  type AttachmentStore,
} from '../backupFiles';

jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn().mockResolvedValue(true),
  shareAsync: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));

const bytes = (...n: number[]) => new Uint8Array(n);

function writeLive(name: string, content: Uint8Array) {
  const dir = new Directory(Paths.document, 'attachments');
  dir.create({ idempotent: true, intermediates: true });
  const f = new File(dir, name);
  f.create();
  f.writeSync(content);
}
const liveNames = () => {
  const dir = new Directory(Paths.document, 'attachments');
  return dir.exists
    ? dir
        .list()
        .map((i) => i.name)
        .sort()
    : [];
};

function seed(repos = makeRepos()) {
  const child = repos.child.create({
    name: 'Sam',
    iepStartDate: '2026-09-01',
    iepEndDate: '2027-08-31',
  });
  const svc = repos.service.create({
    childId: child.id,
    name: 'Speech',
    minutesRequired: 30,
    frequency: 'week',
    startDate: '2026-09-01',
  });
  repos.session.create({
    serviceId: svc.id,
    date: '2026-09-02',
    status: 'delivered',
    minutes: 30,
    photoPath: 'attachments/a.jpg',
  });
  repos.contact.create({
    childId: child.id,
    date: '2026-09-03',
    type: 'call',
    note: 'Called',
    attachmentPath: 'attachments/gone.jpg',
  });
  return repos;
}

afterEach(() => {
  for (const d of ['attachments', 'attachments-import', 'attachments-old']) {
    const dir = new Directory(Paths.document, d);
    if (dir.exists) dir.delete();
  }
  jest.clearAllMocks();
});

describe('exportBackup', () => {
  it('shares one .ieptracker file that reads back, leaves out dead references, and cleans up', async () => {
    writeLive('a.jpg', bytes(1, 2, 3));
    const repos = seed();
    let sharedUri = '';
    let sharedBytes: Uint8Array = new Uint8Array();
    jest.mocked(Sharing.shareAsync).mockImplementation(async (uri) => {
      sharedUri = uri;
      sharedBytes = new File(uri).bytesSync();
    });

    const result = await exportBackup(repos, { exportedOn: '2026-12-09', appVersion: '1.0.0' });

    expect(sharedUri).toMatch(/IEP-backup-2026-12-09\.ieptracker$/);
    const parsed = readArchive(sharedBytes);
    expect(parsed.data.children).toHaveLength(1);
    expect(parsed.data.appVersion).toBe('1.0.0');
    expect([...parsed.files.keys()]).toEqual(['attachments/a.jpg']);
    expect(parsed.data.contacts[0].attachmentPath).toBeNull();
    expect(result.missingFiles).toBe(1);
    expect(new File(sharedUri).exists).toBe(false);
  });

  it('removes the temp file when sharing fails, and throws when sharing is unavailable', async () => {
    const repos = seed();
    jest.mocked(Sharing.shareAsync).mockRejectedValueOnce(new Error('nope'));
    await expect(
      exportBackup(repos, { exportedOn: '2026-12-09', appVersion: '1.0.0' }),
    ).rejects.toThrow('nope');
    expect(new File(Paths.cache, 'IEP-backup-2026-12-09.ieptracker').exists).toBe(false);

    jest.mocked(Sharing.isAvailableAsync).mockResolvedValueOnce(false);
    await expect(
      exportBackup(repos, { exportedOn: '2026-12-09', appVersion: '1.0.0' }),
    ).rejects.toThrow('Sharing is not available');
  });

  it('clearOldBackups removes only backup files', () => {
    const b = new File(Paths.cache, 'IEP-backup-2026-01-01.ieptracker');
    const other = new File(Paths.cache, 'keep.txt');
    b.create();
    other.create();
    clearOldBackups();
    expect(b.exists).toBe(false);
    expect(other.exists).toBe(true);
    other.delete();
  });
});

function importable(): { data: BackupData; files: Map<string, Uint8Array> } {
  const data = buildBackupData(
    {
      children: [
        {
          id: 7,
          name: 'Kai',
          iepStartDate: '2026-01-01',
          iepEndDate: '2026-12-31',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      services: [
        {
          id: 3,
          childId: 7,
          name: 'OT',
          minutesRequired: 45,
          frequency: 'week',
          provider: null,
          setting: null,
          startDate: '2026-01-01',
          endDate: null,
          archived: false,
          sortOrder: 0,
        },
      ],
      sessions: [
        {
          id: 9,
          serviceId: 3,
          date: '2026-02-01',
          status: 'partial',
          minutes: 20,
          note: null,
          photoPath: 'attachments/new.jpg',
          createdAt: '2026-02-01T00:00:00.000Z',
          updatedAt: '2026-02-01T00:00:00.000Z',
        },
      ],
      contacts: [],
      settings: {},
    },
    { exportedAt: '2026-12-09T00:00:00.000Z', appVersion: '1.0.0' },
  );
  return { data, files: new Map([['attachments/new.jpg', bytes(9, 9)]]) };
}

describe('applyBackup', () => {
  it('replaces rows and attachment files, and leaves no staging folders', () => {
    writeLive('a.jpg', bytes(1));
    const repos = seed();
    repos.setting.set('consentAcceptedAt', 'yes');
    const summary = applyBackup(repos, importable());
    expect(summary).toEqual({ children: 1, services: 1, sessions: 1, contacts: 0, photos: 1 });
    expect(repos.child.list().map((c) => [c.id, c.name])).toEqual([[7, 'Kai']]);
    expect(repos.session.get(9)?.minutes).toBe(20);
    expect(repos.contact.listByChild(7)).toEqual([]);
    expect(liveNames()).toEqual(['new.jpg']);
    expect(new Directory(Paths.document, 'attachments-import').exists).toBe(false);
    expect(new Directory(Paths.document, 'attachments-old').exists).toBe(false);
    expect(repos.setting.get('consentAcceptedAt')).toBe('yes');
  });

  it('works when there is no attachments folder yet', () => {
    const repos = makeRepos();
    applyBackup(repos, importable());
    expect(liveNames()).toEqual(['new.jpg']);
  });

  it('leaves existing rows and files untouched when the database write fails', () => {
    writeLive('a.jpg', bytes(1));
    const repos = seed();
    const before = repos.session.list();
    const bad = importable();
    // Two services with the same id: the insert fails inside the transaction.
    bad.data.services.push({ ...bad.data.services[0] });
    expect(() => applyBackup(repos, bad)).toThrow();
    expect(repos.session.list()).toEqual(before);
    expect(repos.child.list()[0].name).toBe('Sam');
    expect(liveNames()).toEqual(['a.jpg']);
    expect(new File(new Directory(Paths.document, 'attachments'), 'a.jpg').bytesSync()).toEqual(
      bytes(1),
    );
    expect(new Directory(Paths.document, 'attachments-import').exists).toBe(false);
    expect(new Directory(Paths.document, 'attachments-old').exists).toBe(false);
  });

  it('rolls the database back and restores the folder when the swap fails', () => {
    writeLive('a.jpg', bytes(1));
    const repos = seed();
    const real = createAttachmentStore();
    const store: AttachmentStore = {
      ...real,
      swap() {
        real.swap();
        throw new Error('disk');
      },
    };
    expect(() => applyBackup(repos, importable(), store)).toThrow('disk');
    expect(repos.child.list()[0].name).toBe('Sam');
    expect(liveNames()).toEqual(['a.jpg']);
    expect(new Directory(Paths.document, 'attachments-import').exists).toBe(false);
  });

  it('recovers files left in the old folder by an import that stopped mid-swap', () => {
    // Earlier run: live folder already renamed aside, staging not yet moved in, then the app died.
    const old = new Directory(Paths.document, 'attachments-old');
    old.create({ idempotent: true, intermediates: true });
    const f = new File(old, 'a.jpg');
    f.create();
    f.writeSync(bytes(1));
    const repos = seed();
    const bad = importable();
    bad.data.services.push({ ...bad.data.services[0] });
    expect(() => applyBackup(repos, bad)).toThrow();
    expect(liveNames()).toEqual(['a.jpg']);
    expect(old.exists).toBe(false);
  });

  it('writes nothing when staging files fails', () => {
    const repos = seed();
    const store: AttachmentStore = {
      stage() {
        throw new Error('full');
      },
      swap: jest.fn(),
      rollback: jest.fn(),
      commit: jest.fn(),
    };
    expect(() => applyBackup(repos, importable(), store)).toThrow('full');
    expect(store.swap).not.toHaveBeenCalled();
    expect(repos.child.list()[0].name).toBe('Sam');
  });
});

describe('pickBackup', () => {
  const pickFile = (content: Uint8Array) => {
    const f = new File(Paths.cache, 'picked.bin');
    f.create({ overwrite: true });
    f.writeSync(content);
    jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValue({
      canceled: false,
      assets: [{ uri: f.uri, name: 'x.ieptracker' }],
    } as DocumentPicker.DocumentPickerResult);
    return f;
  };

  it('returns canceled', async () => {
    jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValue({
      canceled: true,
      assets: null,
    } as DocumentPicker.DocumentPickerResult);
    expect(await pickBackup()).toEqual({ status: 'canceled' });
  });

  it('reads and validates a backup, then deletes the cached copy', async () => {
    const { data, files } = importable();
    const f = pickFile(createArchive(data, files));
    const result = await pickBackup();
    expect(result.status).toBe('ok');
    expect(f.exists).toBe(false);
  });

  it('throws BackupError for a file that is not a backup, and still deletes the copy', async () => {
    const f = pickFile(bytes(1, 2, 3));
    await expect(pickBackup()).rejects.toBeInstanceOf(BackupError);
    expect(f.exists).toBe(false);
  });
});

describe('clearTempFiles (delete all data)', () => {
  it('removes leftover import folders and Expo module temp folders, keeping other cache files', () => {
    const { clearTempFiles } =
      jest.requireActual<typeof import('../deleteAllData')>('../deleteAllData');
    const dirs = [
      new Directory(Paths.document, 'attachments-import'),
      new Directory(Paths.document, 'attachments-old'),
      new Directory(Paths.cache, 'ImagePicker'),
      new Directory(Paths.cache, 'DocumentPicker'),
      new Directory(Paths.cache, 'ImageManipulator'),
      new Directory(Paths.cache, 'Print'),
    ];
    for (const d of dirs) {
      d.create({ idempotent: true, intermediates: true });
      new File(d, 'x.jpg').create();
    }
    const other = new File(Paths.cache, 'keep.txt');
    other.create();
    clearTempFiles();
    for (const d of dirs) expect(d.exists).toBe(false);
    expect(other.exists).toBe(true);
    other.delete();
  });
});
