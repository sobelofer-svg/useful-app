/** @jest-environment node */
import { Zip, ZipPassThrough, strToU8, zipSync, type Zippable } from 'fflate';

import { concat, makeArchive, memoryStaging, readArchive } from '@/test/archive';
import { makeRepos } from '@/test/makeRepos';

import {
  BackupError,
  LIMITS,
  assertArchiveSize,
  assertFileSizes,
  backupFileName,
  buildBackupData,
  dropMissingAttachments,
  readArchiveStream,
  writeArchive,
  crc32,
  formatSummary,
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

const bytesReader = (bytes: Uint8Array, chunk = 1000) => {
  let at = 0;
  return (max: number) => {
    const part = bytes.subarray(at, at + Math.min(max, chunk));
    at += part.length;
    return Promise.resolve(part);
  };
};
const zipOf = (entries: Zippable) => zipSync(entries);
const jsonEntry = (obj: unknown) => strToU8(JSON.stringify(obj));

describe('round trip', () => {
  it('reads back exactly what was built, with files', async () => {
    const data = sampleData();
    const parsed = await readArchive(await makeArchive(data, files()));
    expect(parsed.data).toEqual(data);
    expect([...parsed.files.keys()]).toEqual(['attachments/a.jpg', 'attachments/b.png']);
    expect([...parsed.files.get('attachments/a.jpg')!]).toEqual([1, 2, 3]);
  });

  it('restores into a fresh database with ids and timestamps kept', async () => {
    const data = sampleData();
    const target = makeRepos();
    target.child.create({ name: 'Old', iepStartDate: '2020-01-01', iepEndDate: '2020-12-31' });
    const parsed = await readArchive(await makeArchive(data, files()));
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

  it('rejects a backup with no children', async () => {
    const empty = buildBackupData(
      { children: [], services: [], sessions: [], contacts: [], settings: {} },
      { exportedAt: '2026-12-09T10:00:00.000Z', appVersion: '1.0.0' },
    );
    await expect(readArchive(await makeArchive(empty, new Map()))).rejects.toThrow(
      'This backup has no data to restore.',
    );
  });

  it('refuses to create a backup beyond the limits import enforces', async () => {
    const data = sampleData();
    const tooManyChildren = {
      ...data,
      children: Array.from({ length: LIMITS.children + 1 }, (_, i) => ({
        ...data.children[0],
        id: i + 1,
      })),
    };
    await expect(makeArchive(tooManyChildren, new Map())).rejects.toThrow(BackupError);
    const files = new Map([['attachments/a.jpg', new Uint8Array(LIMITS.attachmentBytes + 1)]]);
    const withPhoto = {
      ...data,
      sessions: [{ ...data.sessions[0], photoPath: 'attachments/a.jpg' }],
      contacts: data.contacts.map((c) => ({ ...c, attachmentPath: null })),
    };
    await expect(makeArchive(withPhoto, files)).rejects.toThrow(/too large to export/);
  });

  it('refuses many photos whose sizes add up past the total limit', () => {
    const each = LIMITS.attachmentBytes;
    const many = Array.from({ length: Math.ceil(LIMITS.totalBytes / each) + 1 }, () => each);
    expect(() => assertFileSizes(many)).toThrow(/too large to export in one file/);
    expect(() => assertFileSizes([each], LIMITS.totalBytes)).toThrow(BackupError);
    expect(() => assertFileSizes([1, 2, 3])).not.toThrow();
  });

  it('rejects an archive file over the size limit before unzipping', async () => {
    expect(() => assertArchiveSize(LIMITS.archiveBytes + 1)).toThrow(/too large to import/);
    expect(() => assertArchiveSize(LIMITS.archiveBytes)).not.toThrow();
    await expect(readArchive(new Uint8Array(0))).rejects.toThrow(BackupError);
  });

  it('allows about 1 GB, bounded by disk space rather than memory', () => {
    expect(LIMITS.totalBytes).toBe(1024 * 1024 * 1024);
    expect(LIMITS.archiveBytes).toBeGreaterThan(LIMITS.totalBytes);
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
  });

  it('leaves out a photo that cannot be read, and its reference, when writing', async () => {
    const chunks: Uint8Array[] = [];
    const result = await writeArchive(
      sampleData(),
      [
        { path: 'attachments/a.jpg', read: () => Promise.resolve(new Uint8Array([1])) },
        { path: 'attachments/b.png', read: () => Promise.reject(new Error('gone')) },
      ],
      (c) => chunks.push(c),
    );
    expect(result.missingFiles).toBe(1);
    expect(result.data.contacts[0].attachmentPath).toBeNull();
    expect(result.data.sessions.find((x) => x.photoPath)?.photoPath).toBe('attachments/a.jpg');
  });
});

describe('rejects bad archives', () => {
  it('rejects bytes that are not a zip', async () => {
    await expect(readArchive(strToU8('hello'))).rejects.toThrow('not a Minutelle backup');
  });

  it('rejects a zip without backup.json', async () => {
    await expect(readArchive(zipOf({ 'other.txt': strToU8('x') }))).rejects.toThrow(BackupError);
  });

  it.each([
    '../evil.jpg',
    'attachments/../evil.jpg',
    '/etc/passwd',
    'attachments/sub/x.jpg',
    'x/y.jpg',
  ])('rejects entry %s', async (name) => {
    const entries: Zippable = { 'backup.json': jsonEntry(clone(sampleData())) };
    entries[name] = strToU8('x');
    await expect(readArchive(zipOf(entries))).rejects.toThrow('unexpected place');
  });

  it('rejects a row pointing outside the attachments folder', async () => {
    const bad = clone(sampleData());
    bad.sessions[0].photoPath = 'attachments/../../secret.db';
    await expect(readArchive(zipOf({ 'backup.json': jsonEntry(bad) }))).rejects.toThrow(
      /attachment path/,
    );
    bad.sessions[0].photoPath = '../a.jpg';
    await expect(readArchive(zipOf({ 'backup.json': jsonEntry(bad) }))).rejects.toThrow(
      /attachment path/,
    );
    bad.sessions[0].photoPath = '/var/a.jpg';
    await expect(readArchive(zipOf({ 'backup.json': jsonEntry(bad) }))).rejects.toThrow(
      /attachment path/,
    );
  });

  it('rejects a referenced file that is not in the archive', async () => {
    const entries = { 'backup.json': jsonEntry(clone(sampleData())) };
    await expect(readArchive(zipOf(entries))).rejects.toThrow('missing one of its photos');
  });

  it('ignores files that no row references, and removes them again', async () => {
    const data = sampleData();
    const bytes = zipOf({
      'backup.json': jsonEntry(data),
      'attachments/a.jpg': strToU8('a'),
      'attachments/b.png': strToU8('b'),
      'attachments/unused.jpg': strToU8('c'),
    });
    const parsed = await readArchive(bytes);
    expect(parsed.files.size).toBe(2);
    expect([...parsed.files.keys()]).not.toContain('attachments/unused.jpg');
  });

  it('rejects an oversize entry before unpacking it', async () => {
    const big = new Uint8Array(LIMITS.attachmentBytes + 1);
    const entries = {
      'backup.json': jsonEntry(clone(sampleData())),
      'attachments/a.jpg': [big, { level: 9 }],
    } as Zippable;
    await expect(readArchive(zipOf(entries))).rejects.toThrow('too large');
  });
});

describe('streaming', () => {
  // Bytes that look like zip headers, to prove entry data is never scanned for signatures.
  const lookalike = () => {
    const out = new Uint8Array(300_000);
    for (let i = 0; i + 4 <= out.length; i += 4) {
      out.set(
        i % 12 === 0
          ? [0x50, 0x4b, 0x03, 0x04]
          : i % 12 === 4
            ? [0x50, 0x4b, 0x07, 0x08]
            : [0x50, 0x4b, 0x01, 0x02],
        i,
      );
    }
    return out;
  };

  it('computes the standard CRC-32', () => {
    expect(crc32(strToU8('123456789'))).toBe(0xcbf43926);
  });

  it('round trips many entries, including bytes that look like zip headers, in tiny and big reads', async () => {
    const data = sampleData();
    const big = lookalike();
    const map = new Map([
      ['attachments/a.jpg', big],
      ['attachments/b.png', new Uint8Array(0)],
    ]);
    const archive = await makeArchive(data, map);
    for (const chunk of [1, 7, 1000, 1024 * 1024]) {
      const parsed = await readArchive(archive, chunk);
      expect(parsed.data).toEqual(data);
      expect(parsed.files.get('attachments/a.jpg')).toEqual(big);
      expect(parsed.files.get('attachments/b.png')).toEqual(new Uint8Array(0));
      expect(parsed.staging.log.opened).toBe(parsed.staging.log.closed);
    }
  });

  it('reads archives made by the earlier in-memory writer (sizes in local headers)', async () => {
    const data = sampleData();
    const bytes = zipSync(
      {
        'backup.json': strToU8(JSON.stringify(data)),
        'attachments/a.jpg': [new Uint8Array([1, 2, 3]), { level: 0 }],
        'attachments/b.png': new Uint8Array([4, 5]),
      },
      { level: 6 },
    );
    const parsed = await readArchive(bytes);
    expect([...parsed.files.get('attachments/b.png')!]).toEqual([4, 5]);
  });

  it('continues a CRC-32 over several chunks', () => {
    const all = new Uint8Array([1, 2, 3, 4, 5, 6, 7]);
    expect(crc32(all.subarray(4), crc32(all.subarray(0, 4)))).toBe(crc32(all));
    expect(crc32(new Uint8Array(0))).toBe(0);
  });

  it('rejects a stored photo whose bytes no longer match the CRC in its header', async () => {
    const bytes = (await makeArchive(sampleData(), files())).slice();
    // Photos are stored uncompressed: flip one byte of a.jpg's data, leaving every size intact.
    const at = bytes.findIndex((b, i) => b === 1 && bytes[i + 1] === 2 && bytes[i + 2] === 3);
    bytes[at] = 9;
    await expect(readArchive(bytes)).rejects.toThrow('not a Minutelle backup');
  });

  it('rejects a deflated entry whose CRC in the header is wrong', async () => {
    const bytes = (await makeArchive(sampleData(), files())).slice();
    // backup.json is the last local entry; corrupt its CRC field (offset 14 of its header).
    let at = -1;
    for (let i = 0; i + 4 < bytes.length; i += 1) {
      if (
        bytes[i] === 0x50 &&
        bytes[i + 1] === 0x4b &&
        bytes[i + 2] === 3 &&
        bytes[i + 3] === 4 &&
        new TextDecoder().decode(bytes.subarray(i + 30, i + 41)) === 'backup.json'
      ) {
        at = i;
      }
    }
    expect(at).toBeGreaterThan(0);
    bytes[at + 14] ^= 0xff;
    await expect(readArchive(bytes)).rejects.toThrow('not a Minutelle backup');
  });

  it('accepts old zipSync backups, including empty files and folders, read in tiny chunks', async () => {
    const bytes = zipSync({
      'backup.json': strToU8(JSON.stringify(sampleData())),
      'attachments/a.jpg': [new Uint8Array([1, 2, 3]), { level: 0 }],
      'attachments/b.png': new Uint8Array([4, 5]),
      'attachments/': new Uint8Array(0),
    });
    for (const chunk of [1, 7, 1000]) {
      const parsed = await readArchive(bytes, chunk);
      expect([...parsed.files.get('attachments/a.jpg')!]).toEqual([1, 2, 3]);
    }
  });

  it('reads entries in any order, with backup.json last', async () => {
    const parsed = await readArchive(await makeArchive(sampleData(), files()));
    expect(parsed.paths).toEqual(['attachments/a.jpg', 'attachments/b.png']);
  });

  it('aborts mid-stream when an entry produces more than its limit, and closes the staged file', async () => {
    const bytes = zipSync({
      'backup.json': jsonEntry(clone(sampleData())),
      'attachments/a.jpg': [new Uint8Array(LIMITS.attachmentBytes + 1), { level: 9 }],
    });
    // Make the header claim a small size, so only the bytes actually produced can reveal it.
    const header = new DataView(bytes.buffer, bytes.byteOffset);
    const at = (() => {
      for (let i = 0; i < bytes.length - 4; i += 1) {
        if (header.getUint32(i, true) === 0x04034b50 && bytes[i + 30] === 0x61 /* a */) return i;
      }
      return -1;
    })();
    expect(at).toBeGreaterThan(-1);
    header.setUint32(at + 22, 10, true);
    const staging = memoryStaging();
    await expect(readArchiveStream({ read: bytesReader(bytes) }, staging.area)).rejects.toThrow(
      'too large',
    );
    expect(staging.log.closed).toBe(staging.log.opened);
    // Stopped long before the end: far less than the limit was handed to the staging area.
    const written = [...staging.files().values()].reduce((n, c) => n + c.length, 0);
    expect(written).toBeLessThanOrEqual(LIMITS.attachmentBytes);
  });

  it('rejects a truncated archive', async () => {
    const archive = await makeArchive(
      sampleData(),
      new Map([['attachments/a.jpg', new Uint8Array(5000).fill(7)]]),
    );
    await expect(readArchive(archive.subarray(0, 3000))).rejects.toBeInstanceOf(BackupError);
  });

  it('rejects entries that do not declare their size (streamed zips with data descriptors)', async () => {
    const chunks: Uint8Array[] = [];
    const zip = new Zip((err, chunk) => {
      if (!err) chunks.push(chunk);
    });
    const json = new ZipPassThrough('backup.json');
    zip.add(json);
    json.push(jsonEntry(clone(sampleData())), true);
    zip.end();
    await expect(readArchive(concat(chunks))).rejects.toThrow('not a Minutelle backup');
  });

  it('rejects an entry with an unknown compression method with a BackupError', async () => {
    const bytes = zipSync({
      'backup.json': jsonEntry(clone(sampleData())),
      'attachments/a.jpg': [strToU8('photo'), { level: 0 }],
    });
    // Set the method of the first local header (backup.json) to 99.
    new DataView(bytes.buffer, bytes.byteOffset).setUint16(8, 99, true);
    const result = readArchive(bytes);
    await expect(result).rejects.toBeInstanceOf(BackupError);
    await expect(result).rejects.toThrow('not a Minutelle backup');
  });

  it('skips empty folder entries, but refuses folder entries without declared sizes', async () => {
    const data = clone(sampleData());
    const ok = zipSync({
      'attachments/': new Uint8Array(0),
      ...Object.fromEntries(files()),
      'backup.json': jsonEntry(data),
    });
    await expect(readArchive(ok)).resolves.toMatchObject({
      paths: ['attachments/a.jpg', 'attachments/b.png'],
    });

    const chunks: Uint8Array[] = [];
    const zip = new Zip((err, chunk) => {
      if (!err) chunks.push(chunk);
    });
    const folder = new ZipPassThrough('attachments/');
    zip.add(folder);
    folder.push(new Uint8Array(4096), true); // sizes only in the data descriptor after the data
    // Followed by a normal archive, so only the folder entry is wrong.
    await expect(readArchive(concat([...chunks, ok]))).rejects.toThrow('not a Minutelle backup');
  });

  it('rejects the same name twice, ignoring case', async () => {
    const bytes = zipSync({
      'backup.json': jsonEntry(clone(sampleData())),
      'attachments/a.jpg': strToU8('1'),
      'attachments/A.jpg': strToU8('2'),
    });
    await expect(readArchive(bytes)).rejects.toThrow('twice');
  });

  it('rejects a backup that holds too many files', async () => {
    const entries: Zippable = { 'backup.json': jsonEntry(clone(sampleData())) };
    for (let i = 0; i < LIMITS.entries; i += 1)
      entries[`attachments/u${i}.jpg`] = [new Uint8Array(0), { level: 0 }];
    await expect(readArchive(zipOf(entries), 1024 * 1024)).rejects.toThrow('too many files');
  });

  it('refuses to write a photo over the per-file limit, or photos past the total', async () => {
    const data = { ...sampleData(), contacts: [] };
    const sink = () => {};
    await expect(
      writeArchive(
        data,
        [
          {
            path: 'attachments/a.jpg',
            read: () => Promise.resolve(new Uint8Array(LIMITS.attachmentBytes + 1)),
          },
        ],
        sink,
      ),
    ).rejects.toThrow(/too large to export/);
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
