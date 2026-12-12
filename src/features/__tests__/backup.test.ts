/** @jest-environment node */
import { strToU8, zipSync, type Zippable } from 'fflate';

import { makeRepos } from '@/test/makeRepos';

import {
  BackupError,
  LIMITS,
  assertArchiveSize,
  assertFileSizes,
  backupFileName,
  buildBackupData,
  createArchive,
  dropMissingAttachments,
  formatSummary,
  readArchive,
  summarizeBackup,
  validateBackup,
  type BackupData,
} from '../backup';

jest.mock('expo-file-system', () => ({ Directory: class {}, File: class {}, Paths: {} }));
jest.mock('expo-image-picker', () => ({}));

function sampleRepos() {
  const repos = makeRepos();
  const child = repos.child.create({
    name: 'Sam',
    iepStartDate: '2026-09-01',
    iepEndDate: '2027-08-31',
  });
  const speech = repos.service.create({
    childId: child.id,
    name: 'Speech',
    minutesRequired: 30,
    frequency: 'week',
    startDate: '2026-09-01',
    provider: 'Ms. Lee',
  });
  const ot = repos.service.create({
    childId: child.id,
    name: 'OT',
    minutesRequired: 60,
    frequency: 'month',
    startDate: '2026-09-01',
    archived: true,
  });
  repos.session.create({
    serviceId: speech.id,
    date: '2026-09-02',
    status: 'delivered',
    minutes: 30,
    photoPath: 'attachments/a.jpg',
    note: 'Went well',
  });
  repos.session.create({ serviceId: ot.id, date: '2026-09-03', status: 'missed', minutes: 0 });
  repos.contact.create({
    childId: child.id,
    date: '2026-09-04',
    type: 'email',
    note: 'Asked about OT',
    attachmentPath: 'attachments/b.png',
  });
  repos.setting.set('consentAcceptedAt', '2026-09-01T00:00:00.000Z');
  return repos;
}

function sampleData(): BackupData {
  const repos = sampleRepos();
  const children = repos.child.list();
  return buildBackupData(
    {
      children,
      services: repos.service.listByChild(children[0].id, { includeArchived: true }),
      sessions: repos.session.list(),
      contacts: repos.contact.listByChild(children[0].id),
      settings: repos.setting.getAll(),
    },
    { exportedAt: '2026-12-09T10:00:00.000Z', appVersion: '1.0.0' },
  );
}

const files = () =>
  new Map<string, Uint8Array>([
    ['attachments/a.jpg', new Uint8Array([1, 2, 3])],
    ['attachments/b.png', new Uint8Array([4, 5])],
  ]);

/** Clone as plain JSON, so tests can break fields freely. */
const clone = (d: BackupData) => JSON.parse(JSON.stringify(d)) as Record<string, any>;

const zipOf = (entries: Zippable) => zipSync(entries);
const jsonEntry = (obj: unknown) => strToU8(JSON.stringify(obj));

describe('round trip', () => {
  it('reads back exactly what was built, with files', () => {
    const data = sampleData();
    const parsed = readArchive(createArchive(data, files()));
    expect(parsed.data).toEqual(data);
    expect([...parsed.files.keys()]).toEqual(['attachments/a.jpg', 'attachments/b.png']);
    expect([...parsed.files.get('attachments/a.jpg')!]).toEqual([1, 2, 3]);
  });

  it('restores into a fresh database with ids and timestamps kept', () => {
    const data = sampleData();
    const target = makeRepos();
    target.child.create({ name: 'Old', iepStartDate: '2020-01-01', iepEndDate: '2020-12-31' });
    const parsed = readArchive(createArchive(data, files()));
    target.transaction((r) => r.backup.replaceAll(parsed.data));
    expect(target.child.list()).toEqual(data.children);
    expect(target.service.listByChild(1, { includeArchived: true })).toEqual(data.services);
    expect(
      target.session
        .list()
        .map((s) => s.id)
        .sort(),
    ).toEqual(data.sessions.map((s) => s.id).sort());
    expect(target.session.get(1)?.createdAt).toBe(
      data.sessions[1]?.createdAt ?? data.sessions[0].createdAt,
    );
    expect(target.contact.listByChild(1)).toEqual(data.contacts);
  });

  it('rejects a backup with no children', () => {
    const empty = buildBackupData(
      { children: [], services: [], sessions: [], contacts: [], settings: {} },
      { exportedAt: '2026-12-09T10:00:00.000Z', appVersion: '1.0.0' },
    );
    expect(() => readArchive(createArchive(empty, new Map()))).toThrow(
      'This backup has no data to restore.',
    );
  });

  it('refuses to create a backup beyond the limits import enforces', () => {
    const data = sampleData();
    const tooManyChildren = {
      ...data,
      children: Array.from({ length: LIMITS.children + 1 }, (_, i) => ({
        ...data.children[0],
        id: i + 1,
      })),
    };
    expect(() => createArchive(tooManyChildren, new Map())).toThrow(BackupError);
    const files = new Map([['attachments/a.jpg', new Uint8Array(LIMITS.attachmentBytes + 1)]]);
    const withPhoto = {
      ...data,
      sessions: [{ ...data.sessions[0], photoPath: 'attachments/a.jpg' }],
      contacts: data.contacts.map((c) => ({ ...c, attachmentPath: null })),
    };
    expect(() => createArchive(withPhoto, files)).toThrow(/too large to export/);
  });

  it('refuses many photos whose sizes add up past the total limit', () => {
    const half = LIMITS.attachmentBytes;
    expect(() => assertFileSizes([half, half])).toThrow(/too large to export in one file/);
    expect(() => assertFileSizes([half], LIMITS.totalBytes)).toThrow(BackupError);
    expect(() => assertFileSizes([1, 2, 3])).not.toThrow();
  });

  it('rejects an archive file over the size limit before unzipping', () => {
    expect(() => assertArchiveSize(LIMITS.archiveBytes + 1)).toThrow(/too large to import/);
    expect(() => assertArchiveSize(LIMITS.archiveBytes)).not.toThrow();
    expect(() => readArchive(new Uint8Array(0))).toThrow(BackupError);
  });

  it('keeps total backup memory small enough for low-end phones', () => {
    expect(LIMITS.totalBytes).toBeLessThanOrEqual(64 * 1024 * 1024);
  });

  it('keeps the archive limit above the total limit so export output can always be imported', () => {
    expect(LIMITS.archiveBytes).toBeGreaterThanOrEqual(LIMITS.totalBytes + LIMITS.entries * 100);
  });

  it('does not write the cached paid status into a backup', () => {
    const d = buildBackupData(
      {
        children: [],
        services: [],
        sessions: [],
        contacts: [],
        settings: { proStatusCached: 'true', reminderDay: '3' },
      },
      { exportedAt: '2026-12-09T10:00:00.000Z', appVersion: '1.0.0' },
    );
    expect(d.settings).toEqual([{ key: 'reminderDay', value: '3' }]);
  });

  it('names the file by date and summarizes with plural forms', () => {
    expect(backupFileName('2026-12-09')).toBe('IEP-backup-2026-12-09.ieptracker');
    expect(formatSummary(summarizeBackup(sampleData()))).toBe(
      '1 child, 2 services, 2 sessions, 1 contact, 2 photos',
    );
    expect(
      formatSummary({ children: 1, services: 4, sessions: 120, contacts: 9, photos: 12 }),
    ).toBe('1 child, 4 services, 120 sessions, 9 contacts, 12 photos');
  });

  it('drops references to files that are missing', () => {
    const data = dropMissingAttachments(sampleData(), new Set(['attachments/a.jpg']));
    expect(data.sessions.find((s) => s.photoPath)?.photoPath).toBe('attachments/a.jpg');
    expect(data.contacts[0].attachmentPath).toBeNull();
    expect(() =>
      createArchive(data, new Map([['attachments/a.jpg', new Uint8Array([1])]])),
    ).not.toThrow();
  });

  it('refuses to build an archive with a missing file', () => {
    expect(() => createArchive(sampleData(), new Map())).toThrow(BackupError);
  });
});

describe('rejects bad archives', () => {
  it('rejects bytes that are not a zip', () => {
    expect(() => readArchive(strToU8('hello'))).toThrow('not a Minutelle backup');
  });

  it('rejects a zip without backup.json', () => {
    expect(() => readArchive(zipOf({ 'other.txt': strToU8('x') }))).toThrow(BackupError);
  });

  it.each([
    '../evil.jpg',
    'attachments/../evil.jpg',
    '/etc/passwd',
    'attachments/sub/x.jpg',
    'x/y.jpg',
  ])('rejects entry %s', (name) => {
    const entries: Zippable = { 'backup.json': jsonEntry(clone(sampleData())) };
    entries[name] = strToU8('x');
    expect(() => readArchive(zipOf(entries))).toThrow('unexpected place');
  });

  it('rejects a row pointing outside the attachments folder', () => {
    const bad = clone(sampleData());
    bad.sessions[0].photoPath = 'attachments/../../secret.db';
    expect(() => readArchive(zipOf({ 'backup.json': jsonEntry(bad) }))).toThrow(/attachment path/);
    bad.sessions[0].photoPath = '../a.jpg';
    expect(() => readArchive(zipOf({ 'backup.json': jsonEntry(bad) }))).toThrow(/attachment path/);
    bad.sessions[0].photoPath = '/var/a.jpg';
    expect(() => readArchive(zipOf({ 'backup.json': jsonEntry(bad) }))).toThrow(/attachment path/);
  });

  it('rejects a referenced file that is not in the archive', () => {
    const entries = { 'backup.json': jsonEntry(clone(sampleData())) };
    expect(() => readArchive(zipOf(entries))).toThrow('missing one of its photos');
  });

  it('ignores files that no row references', () => {
    const data = sampleData();
    const bytes = zipOf({
      'backup.json': jsonEntry(data),
      'attachments/a.jpg': strToU8('a'),
      'attachments/b.png': strToU8('b'),
      'attachments/unused.jpg': strToU8('c'),
    });
    expect(readArchive(bytes).files.size).toBe(2);
  });

  it('rejects an oversize entry before unpacking it', () => {
    const big = new Uint8Array(LIMITS.attachmentBytes + 1);
    const entries = {
      'backup.json': jsonEntry(clone(sampleData())),
      'attachments/a.jpg': [big, { level: 9 }],
    } as Zippable;
    expect(() => readArchive(zipOf(entries))).toThrow('too large');
  });
});

describe('validateBackup', () => {
  const ok = () => clone(sampleData());

  it('accepts a valid backup and ignores unknown fields', () => {
    const d = ok();
    d.extra = 1;
    d.children[0].extra = 'x';
    const out = validateBackup(d);
    expect('extra' in out).toBe(false);
    expect('extra' in out.children[0]).toBe(false);
  });

  it.each([
    ['null', null],
    ['an array', []],
    ['a string', 'x'],
    ['no version', {}],
  ])('rejects %s', (_n, value) => {
    expect(() => validateBackup(value)).toThrow(BackupError);
  });

  it('rejects unsupported and newer schema versions with clear messages', () => {
    expect(() => validateBackup({ ...ok(), schemaVersion: 2 })).toThrow('newer version');
    expect(() => validateBackup({ ...ok(), schemaVersion: 0 })).toThrow(BackupError);
    expect(() => validateBackup({ ...ok(), schemaVersion: '1' })).toThrow(BackupError);
    expect(() => validateBackup({ ...ok(), schemaVersion: 1.5 })).toThrow(BackupError);
  });

  const breakers: [string, (d: Record<string, any>) => void][] = [
    ['bad child date', (d) => (d.children[0].iepStartDate = '2026-13-45')],
    ['child end before start', (d) => (d.children[0].iepEndDate = '2026-08-01')],
    ['empty child name', (d) => (d.children[0].name = '  ')],
    ['non-string child name', (d) => (d.children[0].name = 5)],
    ['bad frequency', (d) => (d.services[0].frequency = 'daily')],
    ['zero minutes required', (d) => (d.services[0].minutesRequired = 0)],
    ['fractional minutes required', (d) => (d.services[0].minutesRequired = 1.5)],
    ['huge minutes required', (d) => (d.services[0].minutesRequired = 10_000_000)],
    ['service end before start', (d) => (d.services[0].endDate = '2020-01-01')],
    ['non-boolean archived', (d) => (d.services[0].archived = 1)],
    ['bad status', (d) => (d.sessions[0].status = 'late')],
    ['negative session minutes', (d) => (d.sessions[0].minutes = -1)],
    ['bad session date', (d) => (d.sessions[0].date = '2026-02-30')],
    ['session date not text', (d) => (d.sessions[0].date = 20260902)],
    ['bad timestamp', (d) => (d.sessions[0].createdAt = 'yesterday')],
    ['overlong note', (d) => (d.sessions[0].note = 'x'.repeat(LIMITS.longText + 1))],
    ['bad contact type', (d) => (d.contacts[0].type = 'fax')],
    ['bad contact date', (d) => (d.contacts[0].date = '09/04/2026')],
    ['missing contact note', (d) => delete d.contacts[0].note],
    ['bad setting key', (d) => (d.settings = [{ key: 'evil', value: 'x' }])],
    ['non-integer id', (d) => (d.sessions[0].id = 'a')],
    ['zero id', (d) => (d.children[0].id = 0)],
    ['duplicate session id', (d) => (d.sessions[1].id = d.sessions[0].id)],
    ['service with unknown child', (d) => (d.services[0].childId = 99)],
    ['session with unknown service', (d) => (d.sessions[0].serviceId = 99)],
    ['contact with unknown child', (d) => (d.contacts[0].childId = 99)],
    ['missing list', (d) => delete d.sessions],
    ['list not an array', (d) => (d.contacts = {})],
    ['row not an object', (d) => (d.sessions = [5])],
    ['missing export date', (d) => delete d.exportedAt],
  ];
  it.each(breakers)('rejects: %s', (_name, mutate) => {
    const d = ok();
    mutate(d);
    expect(() => validateBackup(d)).toThrow(BackupError);
  });

  it('names the table and entry, without quoting content', () => {
    const d = ok();
    d.sessions[1].status = 'secret-value';
    expect(() => validateBackup(d)).toThrow(/sessions, entry 2: status/);
    try {
      validateBackup(d);
    } catch (e) {
      expect((e as Error).message).not.toContain('secret-value');
    }
  });

  it('rejects too many rows', () => {
    const d = ok();
    d.children = Array.from({ length: LIMITS.children + 1 }, (_, i) => ({
      ...d.children[0],
      id: i + 1,
    }));
    expect(() => validateBackup(d)).toThrow('too many');
  });

  it('treats a missing settings list as empty', () => {
    const d = ok();
    delete d.settings;
    expect(validateBackup(d).settings).toEqual([]);
  });
});
