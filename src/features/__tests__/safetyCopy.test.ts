import { Directory, File, Paths } from 'expo-file-system';

import { makeRepos } from '@/test/makeRepos';

import { readArchive } from '@/test/archive';

import { LIMITS } from '../backup';
import {
  PRE_IMPORT_COPY_NAME,
  createPreImportCopy,
  importWithSafetyCopy,
  removePreImportCopy,
  type AttachmentStore,
} from '../backupFiles';
import { deleteAllData } from '../deleteAllData';

jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-notifications', () => ({ cancelAllScheduledNotificationsAsync: jest.fn() }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-print', () => ({}));

const copyFile = () => new File(Paths.document, PRE_IMPORT_COPY_NAME);

function seed() {
  const repos = makeRepos();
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
  repos.session.create({ serviceId: svc.id, date: '2026-09-02', status: 'delivered', minutes: 30 });
  return repos;
}

/** What `pickBackup` returns for a backup with no photos: rows plus an (empty) staging folder. */
async function incoming() {
  const source = seed();
  source.child.update(source.child.list()[0].id, { name: 'Kai' });
  const archive = await capture(source);
  new Directory(Paths.document, 'attachments-import').create({
    idempotent: true,
    intermediates: true,
  });
  return { data: (await readArchive(archive)).data, files: [] as string[] };
}

async function capture(repos: ReturnType<typeof makeRepos>) {
  await createPreImportCopy(repos, { appVersion: '1.0.0' });
  const archive = copyFile().bytesSync();
  removePreImportCopy();
  return archive;
}

afterEach(() => {
  removePreImportCopy();
  for (const d of ['attachments', 'attachments-import', 'attachments-old']) {
    const dir = new Directory(Paths.document, d);
    if (dir.exists) dir.delete();
  }
});

const never = () => Promise.reject(new Error('should not ask'));

describe('safety copy before import', () => {
  it('writes a readable archive of the current data', async () => {
    expect(await createPreImportCopy(seed(), { appVersion: '1.0.0' })).toBe('created');
    const parsed = await readArchive(copyFile().bytesSync());
    expect(parsed.data.children.map((c) => c.name)).toEqual(['Sam']);
    expect(parsed.data.sessions).toHaveLength(1);
  });

  it('reports no_data for an empty phone and writes nothing', async () => {
    expect(await createPreImportCopy(makeRepos(), { appVersion: '1.0.0' })).toBe('no_data');
    expect(copyFile().exists).toBe(false);
  });

  it('creates the copy before the data is replaced, and removes it after success', async () => {
    const repos = seed();
    const parsed = await incoming();
    let existedAtSwap = false;
    let copyAtSwap = new Uint8Array();
    const store: AttachmentStore = {
      stage: () => {},
      swap: () => {
        existedAtSwap = copyFile().exists;
        copyAtSwap = copyFile().bytesSync().slice(); // the swap callback cannot await
      },
      rollback: () => {},
      commit: () => {},
    };
    const summary = await importWithSafetyCopy(repos, parsed, {
      appVersion: '1.0.0',
      continueWithoutCopy: never,
      store,
    });
    expect(summary?.children).toBe(1);
    expect(existedAtSwap).toBe(true);
    expect((await readArchive(copyAtSwap)).data.children[0].name).toBe('Sam'); // the old data, not the incoming data
    expect(repos.child.list().map((c) => c.name)).toEqual(['Kai']);
    expect(copyFile().exists).toBe(false);
  });

  it('keeps the previous copy, and leaves no temp file, when writing a new copy fails', async () => {
    const repos = seed();
    expect(await createPreImportCopy(repos, { appVersion: '1.0.0' })).toBe('created');
    const before = copyFile().bytesSync().slice();
    const dir = new Directory(Paths.document, 'attachments');
    dir.create({ idempotent: true, intermediates: true });
    const photo = new File(dir, 'p.jpg');
    photo.create();
    photo.writeSync(new Uint8Array([1]));
    const row = repos.session.list()[0];
    repos.session.update(row.id, { photoPath: 'attachments/p.jpg' });
    jest
      .spyOn(File.prototype, 'bytes')
      .mockResolvedValue(new Uint8Array(LIMITS.attachmentBytes + 1));
    expect(await createPreImportCopy(repos, { appVersion: '1.0.0' })).toBe('too_large');
    jest.restoreAllMocks();
    expect(copyFile().bytesSync()).toEqual(before);
    expect(new File(Paths.document, `${PRE_IMPORT_COPY_NAME}.tmp`).exists).toBe(false);
  });

  it('replaces the previous copy when a new one is written', async () => {
    const repos = seed();
    await createPreImportCopy(repos, { appVersion: '1.0.0' });
    repos.child.update(repos.child.list()[0].id, { name: 'Lee' });
    expect(await createPreImportCopy(repos, { appVersion: '1.0.0' })).toBe('created');
    expect((await readArchive(copyFile().bytesSync())).data.children[0].name).toBe('Lee');
    expect(new File(Paths.document, `${PRE_IMPORT_COPY_NAME}.tmp`).exists).toBe(false);
  });

  it('keeps the copy and the existing data when the import fails', async () => {
    const repos = seed();
    const store: AttachmentStore = {
      stage: () => {},
      swap: () => {
        throw new Error('disk');
      },
      rollback: jest.fn(),
      commit: jest.fn(),
    };
    await expect(
      importWithSafetyCopy(repos, await incoming(), {
        appVersion: '1.0.0',
        continueWithoutCopy: never,
        store,
      }),
    ).rejects.toThrow('disk');
    expect(copyFile().exists).toBe(true);
    expect((await readArchive(copyFile().bytesSync())).data.children[0].name).toBe('Sam');
    expect(repos.child.list().map((c) => c.name)).toEqual(['Sam']);
  });

  it('asks when the data is too large to copy; declining changes nothing', async () => {
    const repos = seed();
    const rows = Array.from({ length: LIMITS.children + 1 }, () => ({ name: 'x' }));
    jest.spyOn(repos.child, 'list').mockReturnValue(rows as never);
    const ask = jest.fn().mockResolvedValue(false);
    const result = await importWithSafetyCopy(repos, await incoming(), {
      appVersion: '1.0.0',
      continueWithoutCopy: ask,
    });
    expect(ask).toHaveBeenCalledWith('too_large');
    expect(result).toBeNull();
    expect(copyFile().exists).toBe(false);
    jest.restoreAllMocks();
    expect(repos.child.list().map((c) => c.name)).toEqual(['Sam']);
  });

  it('continues without a copy when the user agrees', async () => {
    const repos = seed();
    const real = repos.child.list();
    jest
      .spyOn(repos.child, 'list')
      .mockReturnValueOnce(Array.from({ length: LIMITS.children + 1 }, () => real[0]));
    const result = await importWithSafetyCopy(repos, await incoming(), {
      appVersion: '1.0.0',
      continueWithoutCopy: jest.fn().mockResolvedValue(true),
    });
    expect(result?.children).toBe(1);
    expect(copyFile().exists).toBe(false);
    expect(repos.child.list().map((c) => c.name)).toEqual(['Kai']);
  });

  it('is removed by Delete all data', async () => {
    const repos = seed();
    await createPreImportCopy(repos, { appVersion: '1.0.0' });
    expect(copyFile().exists).toBe(true);
    await deleteAllData(repos);
    expect(copyFile().exists).toBe(false);
  });
});
