import { zipSync, strToU8 } from 'fflate';
import { Directory, File, Paths } from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';

import { makeArchive, readArchive } from '@/test/archive';
import { makeRepos } from '@/test/makeRepos';

import {
  BackupError,
  LIMITS,
  buildBackupData,
  type BackupData,
  type ParsedBackup,
} from '../backup';
import {
  applyBackup,
  clearOldBackups,
  createAttachmentStore,
  discardStagedBackup,
  exportBackup,
  pickBackup,
  type AttachmentStore,
} from '../backupFiles';

jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn().mockResolvedValue(true),
  shareAsync: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('expo-notifications', () => ({}));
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
    const parsed = await readArchive(sharedBytes);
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

  it('fails with a neutral message before writing when the limits are exceeded', async () => {
    const repos = seed();
    writeLive('a.jpg', bytes(1, 2, 3));
    jest.spyOn(File.prototype, 'size', 'get').mockReturnValue(41 * 1024 * 1024);
    const read = jest.spyOn(File.prototype, 'bytes');
    await expect(
      exportBackup(repos, { exportedOn: '2026-12-09', appVersion: '1.0.0' }),
    ).rejects.toThrow(/too large to export/);
    expect(Sharing.shareAsync).not.toHaveBeenCalled();
    expect(new File(Paths.cache, 'IEP-backup-2026-12-09.ieptracker').exists).toBe(false);
    expect(read).not.toHaveBeenCalled();
    jest.restoreAllMocks();
  });

  it('refuses to export when photos together exceed the total limit, without reading them', async () => {
    const repos = seed();
    writeLive('a.jpg', bytes(1, 2, 3));
    jest.spyOn(File.prototype, 'size', 'get').mockReturnValue(LIMITS.totalBytes + 1);
    const read = jest.spyOn(File.prototype, 'bytes');
    await expect(
      exportBackup(repos, { exportedOn: '2026-12-09', appVersion: '1.0.0' }),
    ).rejects.toThrow(/too large to export in one file \(1024\.[0-9] MB.*Remove some photos/);
    expect(read).not.toHaveBeenCalled();
    expect(Sharing.shareAsync).not.toHaveBeenCalled();
    jest.restoreAllMocks();
  });

  it('refuses to export when there is nothing to back up', async () => {
    await expect(
      exportBackup(makeRepos(), { exportedOn: '2026-12-09', appVersion: '1.0.0' }),
    ).rejects.toThrow('no data to back up');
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

function importableData(): BackupData {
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
  return data;
}

const STAGING = () => new Directory(Paths.document, 'attachments-import');

/** Puts files where `pickBackup` leaves them, and returns what it would have returned. */
function stagedImport(
  data: BackupData = importableData(),
  files: Record<string, Uint8Array> = { 'new.jpg': bytes(9, 9) },
): ParsedBackup {
  STAGING().create({ idempotent: true, intermediates: true });
  for (const [name, content] of Object.entries(files)) {
    const f = new File(STAGING(), name);
    f.create();
    f.writeSync(content);
  }
  return { data, files: Object.keys(files).map((n) => `attachments/${n}`) };
}
const importable = () => stagedImport();

describe('applyBackup', () => {
  it('restores only reminder settings, never consent or app lock', () => {
    const repos = seed();
    repos.setting.set('consentAcceptedAt', 'mine');
    repos.setting.set('appLockEnabled', 'false');
    repos.setting.set('reminderEnabled', 'false');
    const parsed = importable();
    parsed.data.settings = [
      { key: 'consentAcceptedAt', value: 'theirs' },
      { key: 'appLockEnabled', value: 'true' },
      { key: 'reminderEnabled', value: 'true' },
      { key: 'reminderDay', value: '3' },
      { key: 'reminderTime', value: '07:30' },
    ];
    applyBackup(repos, parsed);
    expect(repos.setting.get('consentAcceptedAt')).toBe('mine');
    expect(repos.setting.get('appLockEnabled')).toBe('false');
    expect(repos.setting.get('reminderEnabled')).toBe('true');
    expect(repos.setting.get('reminderDay')).toBe('3');
    expect(repos.setting.get('reminderTime')).toBe('07:30');
  });

  it('ignores invalid reminder values and leaves settings alone when the backup has none', () => {
    const repos = seed();
    repos.setting.set('reminderDay', '5');
    const parsed = importable();
    parsed.data.settings = [{ key: 'reminderDay', value: '99' }];
    applyBackup(repos, parsed);
    expect(repos.setting.get('reminderDay')).toBe('5');
  });

  it('rolls reminder settings back with everything else when the import fails', () => {
    const repos = seed();
    repos.setting.set('reminderDay', '5');
    const parsed = importable();
    parsed.data.settings = [{ key: 'reminderDay', value: '2' }];
    const store: AttachmentStore = {
      stage: jest.fn(),
      swap: () => {
        throw new Error('disk');
      },
      rollback: jest.fn(),
      commit: jest.fn(),
    };
    expect(() => applyBackup(repos, parsed, store)).toThrow('disk');
    expect(repos.setting.get('reminderDay')).toBe('5');
  });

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

  // The replaced records are deleted data, like "Delete all data": do not leave them in free pages.
  it('compacts the database after a successful import, and a compaction error does not fail it', () => {
    const repos = seed();
    const compact = jest.spyOn(repos.maintenance, 'compact').mockImplementation(() => {
      throw new Error('busy');
    });
    expect(applyBackup(repos, importable()).children).toBe(1);
    expect(compact).toHaveBeenCalledTimes(1);
    expect(repos.child.list().map((c) => c.name)).toEqual(['Kai']);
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

describe('pickBackup (streaming import)', () => {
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
  const stagedNames = () =>
    STAGING().exists
      ? STAGING()
          .list()
          .map((i) => i.name)
          .sort()
      : [];
  const goodArchive = async (files: Record<string, Uint8Array> = { 'new.jpg': bytes(9, 9) }) =>
    makeArchive(
      importableData(),
      new Map(Object.entries(files).map(([n, b]) => [`attachments/${n}`, b])),
    );
  /** A zip whose attachment claims 10 bytes in its header but really inflates past the limit. */
  const lyingArchive = () => {
    const zip = zipSync({
      'attachments/new.jpg': [new Uint8Array(LIMITS.attachmentBytes + 1), { level: 9 }],
      'backup.json': strToU8(JSON.stringify(importableData())),
    });
    const view = new DataView(zip.buffer, zip.byteOffset);
    view.setUint32(22, 10, true); // first local header: uncompressed size
    return zip;
  };

  it('returns canceled', async () => {
    jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValue({
      canceled: true,
      assets: null,
    } as DocumentPicker.DocumentPickerResult);
    expect(await pickBackup()).toEqual({ status: 'canceled' });
  });

  it('streams attachments into the staging folder, keeps only referenced ones, and deletes the cached copy', async () => {
    const f = pickFile(await goodArchive({ 'new.jpg': bytes(9, 9), 'unused.jpg': bytes(1, 2, 3) }));
    const result = await pickBackup();
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.parsed.files).toEqual(['attachments/new.jpg']);
    expect(stagedNames()).toEqual(['new.jpg']);
    expect(new File(STAGING(), 'new.jpg').bytesSync()).toEqual(bytes(9, 9));
    expect(f.exists).toBe(false);
    discardStagedBackup();
    expect(STAGING().exists).toBe(false);
  });

  it('round trips several photos through export, pick and apply', async () => {
    const photos: Record<string, Uint8Array> = {};
    const lookalike = new Uint8Array(300_000);
    for (let i = 0; i + 4 <= lookalike.length; i += 4) lookalike.set([0x50, 0x4b, 0x03, 0x04], i);
    photos['a.jpg'] = lookalike;
    for (let i = 0; i < 6; i += 1) photos[`p${i}.jpg`] = new Uint8Array(70_000 + i).fill(i + 1);
    for (const [name, content] of Object.entries(photos)) writeLive(name, content);
    const source = seed();
    for (let i = 0; i < 6; i += 1) {
      source.contact.create({
        childId: source.child.list()[0].id,
        date: '2026-09-05',
        type: 'call',
        note: `n${i}`,
        attachmentPath: `attachments/p${i}.jpg`,
      });
    }
    let shared = new Uint8Array();
    jest.mocked(Sharing.shareAsync).mockImplementation(async (uri) => {
      shared = new File(uri).bytesSync().slice();
    });
    const exported = await exportBackup(source, { exportedOn: '2026-12-09', appVersion: '1.0.0' });
    expect(exported.summary.photos).toBe(7);

    // A different phone: no attachments yet.
    new Directory(Paths.document, 'attachments').delete();
    pickFile(shared);
    const picked = await pickBackup();
    if (picked.status !== 'ok') throw new Error('expected ok');
    const target = makeRepos();
    applyBackup(target, picked.parsed);
    expect(liveNames()).toEqual(Object.keys(photos).sort());
    for (const [name, content] of Object.entries(photos)) {
      expect(new File(new Directory(Paths.document, 'attachments'), name).bytesSync()).toEqual(
        content,
      );
    }
    expect(target.session.list()).toHaveLength(1);
    expect(STAGING().exists).toBe(false);
  });

  it('checks the file size before reading it, and still deletes the copy', async () => {
    const f = pickFile(bytes(1, 2, 3));
    jest.spyOn(File.prototype, 'size', 'get').mockReturnValue(LIMITS.archiveBytes + 1);
    const open = jest.spyOn(File.prototype, 'open');
    await expect(pickBackup()).rejects.toThrow(/too large to import \(1075\.[0-9] MB/);
    expect(open).not.toHaveBeenCalled();
    jest.restoreAllMocks();
    expect(f.exists).toBe(false);
    expect(STAGING().exists).toBe(false);
  });

  it('refuses with a neutral message when free space is too low, before reading', async () => {
    const f = pickFile(await goodArchive());
    jest.spyOn(Paths, 'availableDiskSpace', 'get').mockReturnValue(1024);
    await expect(pickBackup()).rejects.toThrow(/not enough free space.*import/);
    jest.restoreAllMocks();
    expect(f.exists).toBe(false);
    expect(STAGING().exists).toBe(false);
  });

  it('throws BackupError for a file that is not a backup, and still deletes the copy', async () => {
    const f = pickFile(bytes(1, 2, 3));
    await expect(pickBackup()).rejects.toBeInstanceOf(BackupError);
    expect(f.exists).toBe(false);
    expect(STAGING().exists).toBe(false);
  });

  it('aborts when an entry grows past its limit while streaming, and removes the staging folder', async () => {
    const f = pickFile(lyingArchive());
    await expect(pickBackup()).rejects.toThrow(/too large/);
    expect(STAGING().exists).toBe(false);
    expect(f.exists).toBe(false);
  });

  it('removes the staging folder when validation fails after files were staged', async () => {
    const zip = zipSync({
      'attachments/new.jpg': strToU8('photo'),
      'backup.json': strToU8('{ not json'),
    });
    pickFile(zip);
    await expect(pickBackup()).rejects.toThrow('not a Minutelle backup');
    expect(STAGING().exists).toBe(false);
  });

  it('removes the staging folder when a referenced photo is missing', async () => {
    const zip = zipSync({
      'attachments/other.jpg': strToU8('photo'),
      'backup.json': strToU8(JSON.stringify(importableData())),
    });
    pickFile(zip);
    await expect(pickBackup()).rejects.toThrow('missing one of its photos');
    expect(STAGING().exists).toBe(false);
  });

  it.each(['../evil.jpg', 'attachments/../evil.jpg', '/evil.jpg', 'attachments/sub/x.jpg'])(
    'rejects entry %s without writing outside the staging folder',
    async (name) => {
      pickFile(zipSync({ [name]: strToU8('x'), 'backup.json': strToU8('{}') }));
      await expect(pickBackup()).rejects.toThrow('unexpected place');
      expect(STAGING().exists).toBe(false);
      expect(new File(Paths.document, 'evil.jpg').exists).toBe(false);
      expect(new File(Paths.cache, 'evil.jpg').exists).toBe(false);
      expect(new File(Paths.document, 'attachments', 'x.jpg').exists).toBe(false);
    },
  );

  it('replaces a staging folder left by an earlier attempt', async () => {
    STAGING().create({ idempotent: true, intermediates: true });
    new File(STAGING(), 'stale.jpg').create();
    pickFile(await goodArchive());
    await pickBackup();
    expect(stagedNames()).toEqual(['new.jpg']);
    discardStagedBackup();
  });
});

describe('applyBackup with staged files', () => {
  it('refuses when the staged files are gone, and changes nothing', () => {
    writeLive('a.jpg', bytes(1));
    const repos = seed();
    const parsed = importable();
    discardStagedBackup();
    expect(() => applyBackup(repos, parsed)).toThrow(/no longer available/);
    expect(repos.child.list()[0].name).toBe('Sam');
    expect(liveNames()).toEqual(['a.jpg']);
  });

  it('exporting while an import is waiting for confirmation keeps the staged files', async () => {
    const repos = seed();
    writeLive('a.jpg', bytes(1, 2, 3));
    const picked = await (async () => {
      const f = new File(Paths.cache, 'picked.bin');
      f.create({ overwrite: true });
      f.writeSync(
        await makeArchive(importableData(), new Map([['attachments/new.jpg', bytes(9, 9)]])),
      );
      jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValue({
        canceled: false,
        assets: [{ uri: f.uri, name: 'x.ieptracker' }],
      } as DocumentPicker.DocumentPickerResult);
      return pickBackup();
    })();
    expect(picked.status).toBe('ok');
    if (picked.status !== 'ok') return;
    await exportBackup(repos, { exportedOn: '2026-12-09', appVersion: '1.0.0' });
    expect(new File(STAGING(), 'new.jpg').exists).toBe(true);
    // The import can still be applied afterwards.
    expect(applyBackup(repos, picked.parsed).children).toBe(1);
    expect(new File(new Directory(Paths.document, 'attachments'), 'new.jpg').exists).toBe(true);
  });

  it('clearOldBackups also removes staged files that were never imported', () => {
    importable();
    clearOldBackups();
    expect(STAGING().exists).toBe(false);
  });
});

describe('export limits on disk', () => {
  it('refuses with a neutral message when free space is too low, and creates nothing', async () => {
    writeLive('a.jpg', bytes(1, 2, 3));
    jest.spyOn(Paths, 'availableDiskSpace', 'get').mockReturnValue(1024);
    await expect(
      exportBackup(seed(), { exportedOn: '2026-12-09', appVersion: '1.0.0' }),
    ).rejects.toThrow(/not enough free space.*Nothing was created/);
    jest.restoreAllMocks();
    expect(Sharing.shareAsync).not.toHaveBeenCalled();
    expect(new File(Paths.cache, 'IEP-backup-2026-12-09.ieptracker').exists).toBe(false);
  });

  it('deletes the partly written file when a photo turns out larger than its size said', async () => {
    writeLive('a.jpg', bytes(1, 2, 3));
    jest
      .spyOn(File.prototype, 'bytes')
      .mockResolvedValue(new Uint8Array(LIMITS.attachmentBytes + 1));
    await expect(
      exportBackup(seed(), { exportedOn: '2026-12-09', appVersion: '1.0.0' }),
    ).rejects.toThrow(/too large to export/);
    jest.restoreAllMocks();
    expect(new File(Paths.cache, 'IEP-backup-2026-12-09.ieptracker').exists).toBe(false);
    expect(new File(Paths.cache, 'IEP-backup-2026-12-09.ieptracker.tmp').exists).toBe(false);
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
