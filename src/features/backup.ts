import { Unzip, UnzipInflate, deflateSync, strFromU8, strToU8 } from 'fflate';

import { Platform } from 'react-native';

import { SETTING_KEYS, type SettingKey } from '@/db/repositories';
import {
  CONTACT_TYPES,
  FREQUENCIES,
  SESSION_STATUSES,
  type Child,
  type Contact,
  type Service,
  type Session,
} from '@/db/schema';
import {
  ValidationError,
  assertInteger,
  validateChildDates,
  validateContactFields,
  validateServiceDates,
  validateServiceFields,
  validateSessionFields,
} from '@/db/validate';
import { isSafeAttachmentPath } from '@/lib/attachmentPaths';
import { platformFeatures } from '@/lib/platformFeatures';

/**
 * Backup file format: a zip (extension `.ieptracker`) holding `backup.json` and
 * `attachments/<name>` files. Pure functions only; device file access is in `backupFiles.ts`.
 */
export const BACKUP_SCHEMA_VERSION = 1;
export const BACKUP_JSON_NAME = 'backup.json';
export const BACKUP_EXTENSION = 'ieptracker';

/**
 * Size limits protect the phone from a huge or crafted file. Export enforces the same numbers, so
 * a backup this app creates can always be imported. Export and import stream one entry at a time
 * (see `writeArchive` and `readArchiveStream`), so memory use does not depend on the total: peak is
 * one photo (at most `attachmentBytes`, usually under 1 MB) plus `backup.json` plus small buffers.
 * The caps are bounded by free disk space instead, which both sides check first.
 * `archiveBytes` leaves room above `totalBytes` for zip headers (about 100 bytes per entry, at
 * most `entries`).
 */
export const LIMITS = {
  archiveBytes: Math.round(1.05 * 1024 * 1024 * 1024),
  totalBytes: 1024 * 1024 * 1024,
  jsonBytes: 24 * 1024 * 1024,
  attachmentBytes: 40 * 1024 * 1024,
  entries: 50_001,
  children: 20,
  services: 500,
  sessions: 50_000,
  contacts: 10_000,
  shortText: 200,
  longText: 20_000,
  minutes: 100_000,
} as const;

/** Settings left out of backup files: a cache of the store's answer, not user data. */
const NOT_BACKED_UP: readonly SettingKey[] = ['proStatusCached'];

export type BackupSetting = { key: SettingKey; value: string };

export type BackupData = {
  schemaVersion: number;
  exportedAt: string;
  appVersion: string;
  children: Child[];
  services: Service[];
  sessions: Session[];
  contacts: Contact[];
  settings: BackupSetting[];
};

/** A problem with a backup file. The message is safe to show to the user and holds no app content. */
export class BackupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BackupError';
  }
}

/** Not enough free space on the phone. Neutral message, nothing was changed. */
export class NotEnoughSpaceError extends BackupError {
  constructor(action: 'create' | 'import') {
    const place = platformFeatures(Platform.OS).dataPlace;
    super(
      action === 'create'
        ? `There is not enough free space ${place} to create the backup. Free up some space, then try again. Nothing was created.`
        : `There is not enough free space ${place} to import this backup. Free up some space, then try again.`,
    );
    this.name = 'NotEnoughSpaceError';
  }
}

export const NO_DATA_MESSAGE = 'There is no data to back up yet.';

export const backupFileName = (exportedOn: string) =>
  `IEP-backup-${exportedOn}.${BACKUP_EXTENSION}`;

// ---------------------------------------------------------------------------------------------
// Build

export function buildBackupData(
  rows: {
    children: Child[];
    services: Service[];
    sessions: Session[];
    contacts: Contact[];
    settings: Partial<Record<SettingKey, string>>;
  },
  meta: { exportedAt: string; appVersion: string },
): BackupData {
  return {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: meta.exportedAt,
    appVersion: meta.appVersion,
    children: rows.children,
    services: rows.services,
    sessions: rows.sessions,
    contacts: rows.contacts,
    settings: SETTING_KEYS.flatMap((key) => {
      // Local-only values that are never written to a backup.
      if (NOT_BACKED_UP.includes(key)) return [];
      const value = rows.settings[key];
      return value === undefined ? [] : [{ key, value }];
    }),
  };
}

/** Unique attachment paths referenced by sessions and contacts, sorted. */
export function referencedAttachments(data: BackupData): string[] {
  const set = new Set<string>();
  for (const s of data.sessions) if (s.photoPath) set.add(s.photoPath);
  for (const c of data.contacts) if (c.attachmentPath) set.add(c.attachmentPath);
  return [...set].sort();
}

/** Clears references to files that are not available, so the backup stays self-consistent. */
export function dropMissingAttachments(
  data: BackupData,
  available: ReadonlySet<string>,
): BackupData {
  const keep = (p: string | null) => (p && available.has(p) ? p : null);
  return {
    ...data,
    sessions: data.sessions.map((s) => ({ ...s, photoPath: keep(s.photoPath) })),
    contacts: data.contacts.map((c) => ({ ...c, attachmentPath: keep(c.attachmentPath) })),
  };
}

export const megabytes = (bytes: number) => Math.max(0.1, Math.ceil(bytes / 104_857.6) / 10);

const tooLarge = (bytes: number) =>
  `This backup is too large to export in one file (${megabytes(bytes)} MB; the limit is ${LIMITS.totalBytes / 1024 / 1024} MB). Remove some photos, then try again. Nothing was created.`;
const TOO_LARGE = tooLarge(LIMITS.totalBytes + 1);

/** Throws a neutral `BackupError` if a backup of these rows could not be imported again. */
export function assertRowCounts(rows: {
  children: unknown[];
  services: unknown[];
  sessions: unknown[];
  contacts: unknown[];
}): void {
  if (
    rows.children.length > LIMITS.children ||
    rows.services.length > LIMITS.services ||
    rows.sessions.length > LIMITS.sessions ||
    rows.contacts.length > LIMITS.contacts
  ) {
    throw new BackupError(
      'This phone holds more records than a backup file can include. Nothing was created.',
    );
  }
}

/**
 * Throws if the files (by size, before they are read) would exceed what import accepts.
 * `extraBytes` is the size of `backup.json` when it is already known.
 */
export function assertFileSizes(sizes: readonly number[], extraBytes = 0): void {
  const total = sizes.reduce((a, b) => a + b, extraBytes);
  if (sizes.length + 1 > LIMITS.entries) throw new BackupError(tooLarge(total));
  if (sizes.some((size) => size > LIMITS.attachmentBytes) || total > LIMITS.totalBytes) {
    throw new BackupError(tooLarge(total));
  }
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

/**
 * CRC-32 of the bytes, as zip stores it. Pass the previous result as `previous` to continue over
 * the next chunk of the same data.
 */
export function crc32(data: Uint8Array, previous = 0): number {
  let c = (previous ^ 0xffffffff) >>> 0;
  for (let i = 0; i < data.length; i += 1) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * Writes a zip one entry at a time to `sink`. Every local header carries the real sizes and CRC
 * (no "data descriptor" after the data): the entry is in memory when it is added, so they are
 * known. That matters for reading: a streaming reader can only skip to the next entry reliably
 * when sizes come first; otherwise it has to scan the data for the next header signature, which
 * random photo bytes can imitate. Only the small central directory is kept until `finish`.
 */
class ZipEntryWriter {
  private offset = 0;
  private readonly records: {
    name: Uint8Array;
    method: number;
    crc: number;
    packed: number;
    size: number;
    at: number;
  }[] = [];

  constructor(
    private readonly sink: (chunk: Uint8Array) => void,
    private readonly maxBytes: number,
  ) {}

  /** Bytes written so far. */
  get length() {
    return this.offset;
  }

  private emit(chunk: Uint8Array) {
    this.offset += chunk.length;
    if (this.offset > this.maxBytes) throw new BackupError(TOO_LARGE);
    this.sink(chunk);
  }

  add(name: string, data: Uint8Array, compress: boolean) {
    const nameBytes = strToU8(name);
    const packed = compress ? deflateSync(data, { level: 6 }) : data;
    const record = {
      name: nameBytes,
      method: compress ? 8 : 0,
      crc: crc32(data),
      packed: packed.length,
      size: data.length,
      at: this.offset,
    };
    const header = new Uint8Array(30 + nameBytes.length);
    const v = new DataView(header.buffer);
    v.setUint32(0, 0x04034b50, true);
    v.setUint16(4, 20, true); // version needed
    v.setUint16(8, record.method, true);
    v.setUint16(12, 0x21, true); // date: 1980-01-01 (nothing here depends on the time)
    v.setUint32(14, record.crc, true);
    v.setUint32(18, record.packed, true);
    v.setUint32(22, record.size, true);
    v.setUint16(26, nameBytes.length, true);
    header.set(nameBytes, 30);
    this.emit(header);
    this.emit(packed);
    this.records.push(record);
  }

  /** Writes the central directory and returns the archive size. */
  finish(): number {
    if (this.records.length > 0xffff) throw new BackupError(TOO_LARGE);
    const start = this.offset;
    for (const r of this.records) {
      const entry = new Uint8Array(46 + r.name.length);
      const v = new DataView(entry.buffer);
      v.setUint32(0, 0x02014b50, true);
      v.setUint16(4, 20, true); // version made by
      v.setUint16(6, 20, true); // version needed
      v.setUint16(10, r.method, true);
      v.setUint16(14, 0x21, true);
      v.setUint32(16, r.crc, true);
      v.setUint32(20, r.packed, true);
      v.setUint32(24, r.size, true);
      v.setUint16(28, r.name.length, true);
      v.setUint32(42, r.at, true);
      entry.set(r.name, 46);
      this.emit(entry);
    }
    const end = new Uint8Array(22);
    const v = new DataView(end.buffer);
    v.setUint32(0, 0x06054b50, true);
    v.setUint16(8, this.records.length, true);
    v.setUint16(10, this.records.length, true);
    v.setUint32(12, this.offset - start, true);
    v.setUint32(16, start, true);
    this.emit(end);
    return this.offset;
  }
}

/** A photo to include: read on demand, so only one is in memory at a time. */
export type ArchivePhoto = { path: string; read: () => Promise<Uint8Array> };

/**
 * Streams a backup to `sink` (called with each chunk, in order). Photos go first, one at a time:
 * read, checked against LIMITS, written, released. A photo that cannot be read is left out, and
 * `backup.json` (written last) drops the reference to it. Throws `BackupError` if the result
 * would exceed LIMITS (the same checks `readArchiveStream` applies); the caller discards the
 * partial output.
 */
export async function writeArchive(
  base: BackupData,
  photos: readonly ArchivePhoto[],
  sink: (chunk: Uint8Array) => void,
): Promise<{ data: BackupData; missingFiles: number; bytes: number }> {
  assertRowCounts(base);
  const zip = new ZipEntryWriter(sink, LIMITS.archiveBytes);
  const written = new Set<string>();
  let total = 0;
  if (photos.length + 1 > LIMITS.entries) throw new BackupError(tooLarge(total));
  for (const photo of photos) {
    let bytes: Uint8Array | null;
    try {
      bytes = await photo.read();
    } catch {
      bytes = null; // treated as missing
    }
    if (!bytes) continue;
    total += bytes.length;
    if (bytes.length > LIMITS.attachmentBytes || total > LIMITS.totalBytes) {
      throw new BackupError(tooLarge(total));
    }
    // Photos are already compressed; store them as they are.
    zip.add(photo.path, bytes, false);
    written.add(photo.path);
    bytes = null; // release before the next photo is read
  }
  const data = dropMissingAttachments(base, written);
  const json = strToU8(JSON.stringify(data));
  if (json.length > LIMITS.jsonBytes || total + json.length > LIMITS.totalBytes) {
    throw new BackupError(TOO_LARGE);
  }
  zip.add(BACKUP_JSON_NAME, json, true);
  return { data, missingFiles: photos.length - written.size, bytes: zip.finish() };
}

// ---------------------------------------------------------------------------------------------
// Validate

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function text(row: Record<string, unknown>, field: string, max: number, required: boolean): string {
  const v = row[field];
  if (typeof v !== 'string') throw new ValidationError(field, 'must be text');
  if (v.length > max) throw new ValidationError(field, 'is too long');
  if (required && v.trim() === '') throw new ValidationError(field, 'must not be empty');
  return v;
}

function optText(row: Record<string, unknown>, field: string, max: number): string | null {
  const v = row[field];
  if (v === null || v === undefined) return null;
  return text(row, field, max, false);
}

function timestamp(row: Record<string, unknown>, field: string): string {
  const v = text(row, field, 40, true);
  if (Number.isNaN(Date.parse(v))) throw new ValidationError(field, 'must be a valid timestamp');
  return v;
}

function id(row: Record<string, unknown>, field: string): number {
  const v = row[field];
  assertInteger(field, v, 1);
  if (v > Number.MAX_SAFE_INTEGER) throw new ValidationError(field, 'is too large');
  return v;
}

function bool(row: Record<string, unknown>, field: string): boolean {
  const v = row[field];
  if (typeof v !== 'boolean') throw new ValidationError(field, 'must be true or false');
  return v;
}

function path(row: Record<string, unknown>, field: string): string | null {
  const v = row[field];
  if (v === null || v === undefined) return null;
  if (typeof v !== 'string' || !isSafeAttachmentPath(v)) {
    throw new ValidationError(field, 'is not a valid attachment path');
  }
  return v;
}

function oneOf<T extends string>(
  row: Record<string, unknown>,
  field: string,
  allowed: readonly T[],
) {
  const v = row[field];
  if (!allowed.includes(v as T)) throw new ValidationError(field, 'is not a known value');
  return v as T;
}

function rows<T>(
  table: string,
  value: unknown,
  max: number,
  parse: (row: Record<string, unknown>) => T,
): T[] {
  if (!Array.isArray(value)) throw new BackupError(`The backup is missing its ${table} list.`);
  if (value.length > max) throw new BackupError(`The backup has too many ${table}.`);
  return value.map((raw, i) => {
    try {
      if (!isRecord(raw)) throw new ValidationError('row', 'must be an object');
      return parse(raw);
    } catch (e) {
      if (e instanceof ValidationError) {
        throw new BackupError(`The backup is not valid (${table}, entry ${i + 1}: ${e.message}).`);
      }
      throw e;
    }
  });
}

function parseChild(r: Record<string, unknown>): Child {
  const row: Child = {
    id: id(r, 'id'),
    name: text(r, 'name', LIMITS.shortText, true),
    iepStartDate: text(r, 'iepStartDate', 10, true),
    iepEndDate: text(r, 'iepEndDate', 10, true),
    createdAt: timestamp(r, 'createdAt'),
  };
  validateChildDates(row.iepStartDate, row.iepEndDate);
  return row;
}

function parseService(r: Record<string, unknown>): Service {
  const minutesRequired = r.minutesRequired;
  assertInteger('minutesRequired', minutesRequired, 1);
  if (minutesRequired > LIMITS.minutes)
    throw new ValidationError('minutesRequired', 'is too large');
  const sortOrder = r.sortOrder;
  assertInteger('sortOrder', sortOrder, -1_000_000);
  if (sortOrder > 1_000_000) throw new ValidationError('sortOrder', 'is too large');
  const row: Service = {
    id: id(r, 'id'),
    childId: id(r, 'childId'),
    name: text(r, 'name', LIMITS.shortText, true),
    minutesRequired,
    frequency: oneOf(r, 'frequency', FREQUENCIES),
    provider: optText(r, 'provider', LIMITS.shortText),
    setting: optText(r, 'setting', LIMITS.shortText),
    startDate: text(r, 'startDate', 10, true),
    endDate: optText(r, 'endDate', 10),
    archived: bool(r, 'archived'),
    sortOrder,
  };
  validateServiceFields(row);
  validateServiceDates(row.startDate, row.endDate);
  return row;
}

function parseSession(r: Record<string, unknown>): Session {
  const minutes = r.minutes;
  assertInteger('minutes', minutes, 0);
  if (minutes > LIMITS.minutes) throw new ValidationError('minutes', 'is too large');
  const row: Session = {
    id: id(r, 'id'),
    serviceId: id(r, 'serviceId'),
    date: text(r, 'date', 10, true),
    status: oneOf(r, 'status', SESSION_STATUSES),
    minutes,
    note: optText(r, 'note', LIMITS.longText),
    photoPath: path(r, 'photoPath'),
    createdAt: timestamp(r, 'createdAt'),
    updatedAt: timestamp(r, 'updatedAt'),
  };
  validateSessionFields(row);
  return row;
}

function parseContact(r: Record<string, unknown>): Contact {
  const row: Contact = {
    id: id(r, 'id'),
    childId: id(r, 'childId'),
    date: text(r, 'date', 10, true),
    type: oneOf(r, 'type', CONTACT_TYPES),
    person: optText(r, 'person', LIMITS.shortText),
    note: text(r, 'note', LIMITS.longText, false),
    attachmentPath: path(r, 'attachmentPath'),
    createdAt: timestamp(r, 'createdAt'),
    updatedAt: timestamp(r, 'updatedAt'),
  };
  validateContactFields(row);
  return row;
}

function parseSetting(r: Record<string, unknown>): BackupSetting {
  return {
    key: oneOf(r, 'key', SETTING_KEYS),
    value: text(r, 'value', LIMITS.shortText, false),
  };
}

function assertUniqueIds(table: string, list: { id: number }[]) {
  const seen = new Set<number>();
  for (const row of list) {
    if (seen.has(row.id)) throw new BackupError(`The backup is not valid (duplicate ${table}).`);
    seen.add(row.id);
  }
}

/**
 * Strictly validates parsed JSON. Every row goes through the same checks as the repositories
 * (dates, enums, whole numbers), attachment paths must be plain `attachments/<name>`, and rows
 * must point at rows that exist. Returns a clean copy holding only the known fields.
 */
export function validateBackup(input: unknown): BackupData {
  if (!isRecord(input)) throw new BackupError('This file is not a Minutelle backup.');
  const version = input.schemaVersion;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new BackupError('This file is not a Minutelle backup.');
  }
  if (version > BACKUP_SCHEMA_VERSION) {
    throw new BackupError(
      'This backup was made by a newer version of the app. Update the app first.',
    );
  }
  if (version !== BACKUP_SCHEMA_VERSION) {
    throw new BackupError('This backup version is not supported.');
  }

  const meta = { schemaVersion: version } as Pick<BackupData, 'schemaVersion'>;
  const exportedAt = input.exportedAt;
  if (typeof exportedAt !== 'string' || Number.isNaN(Date.parse(exportedAt))) {
    throw new BackupError('The backup is not valid (export date).');
  }
  const appVersion = input.appVersion;
  if (typeof appVersion !== 'string' || appVersion.length > 40) {
    throw new BackupError('The backup is not valid (app version).');
  }

  const children = rows('children', input.children, LIMITS.children, parseChild);
  const services = rows('services', input.services, LIMITS.services, parseService);
  const sessions = rows('sessions', input.sessions, LIMITS.sessions, parseSession);
  const contacts = rows('contacts', input.contacts, LIMITS.contacts, parseContact);
  const settings =
    input.settings === undefined
      ? []
      : rows('settings', input.settings, SETTING_KEYS.length * 2, parseSetting);

  if (children.length === 0) throw new BackupError('This backup has no data to restore.');

  assertUniqueIds('children', children);
  assertUniqueIds('services', services);
  assertUniqueIds('sessions', sessions);
  assertUniqueIds('contacts', contacts);

  const childIds = new Set(children.map((c) => c.id));
  const serviceIds = new Set(services.map((s) => s.id));
  if (services.some((s) => !childIds.has(s.childId))) {
    throw new BackupError('The backup is not valid (a service points to a missing child).');
  }
  if (contacts.some((c) => !childIds.has(c.childId))) {
    throw new BackupError('The backup is not valid (a contact points to a missing child).');
  }
  if (sessions.some((s) => !serviceIds.has(s.serviceId))) {
    throw new BackupError('The backup is not valid (a session points to a missing service).');
  }

  return { ...meta, exportedAt, appVersion, children, services, sessions, contacts, settings };
}

/** Parses and validates the text of `backup.json`. */
export function parseBackupJson(json: string): BackupData {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new BackupError('This file is not a Minutelle backup.');
  }
  return validateBackup(parsed);
}

// ---------------------------------------------------------------------------------------------
// Read

export type ParsedBackup = {
  data: BackupData;
  /**
   * Paths (`attachments/<name>`) of the files rows reference. Each one was already written to the
   * staging folder while reading; nothing else was kept.
   */
  files: string[];
};

/** Import check on the file's size, done before the file is read. */
export function assertArchiveSize(size: number): void {
  if (size > LIMITS.archiveBytes) {
    throw new BackupError(
      `This backup file is too large to import (${megabytes(size)} MB; the limit is ${megabytes(
        LIMITS.archiveBytes,
      )} MB).`,
    );
  }
}

/** Where the archive's bytes come from. `read` returns an empty array at the end. */
export type ByteSource = { read: (max: number) => Promise<Uint8Array> };
/** Receives one attachment's bytes; closed when the entry ends or the import fails. */
export type StagedWriter = { write: (chunk: Uint8Array) => void; close: () => void };
/** Where attachments are written while reading, so they never pile up in memory. */
export type StagingArea = {
  open: (path: string) => StagedWriter;
  remove: (path: string) => void;
};

const READ_CHUNK = 1024 * 1024;
/**
 * Bytes handed to the unzipper at a time. Deflate can expand about 1000 times, so this bounds the
 * memory one crafted entry can take before the size checks stop it (about 64 MB).
 */
const PUSH_SLICE = 64 * 1024;

/**
 * Follows the local file headers in the raw byte stream and records each entry's CRC-32 (fflate
 * does not expose it). Entries must carry real sizes in their headers, which `readArchiveStream`
 * already requires, so each entry's length is known and the next header can be found exactly.
 * Stops at the first thing that is not a local header (the central directory). An entry whose
 * sizes are missing or zip64 gets `undefined`, which the reader refuses.
 */
class CrcScanner {
  readonly crcs: (number | undefined)[] = [];
  private head = new Uint8Array(30);
  private have = 0;
  private skip = 0;
  private done = false;

  feed(chunk: Uint8Array) {
    let i = 0;
    while (i < chunk.length && !this.done) {
      if (this.skip > 0) {
        const n = Math.min(this.skip, chunk.length - i);
        this.skip -= n;
        i += n;
        continue;
      }
      const n = Math.min(30 - this.have, chunk.length - i);
      this.head.set(chunk.subarray(i, i + n), this.have);
      this.have += n;
      i += n;
      if (this.have < 30) break;
      this.have = 0;
      const v = new DataView(this.head.buffer);
      if (v.getUint32(0, true) !== 0x04034b50) {
        this.done = true;
        break;
      }
      const flags = v.getUint16(6, true);
      const packed = v.getUint32(18, true);
      const unusable =
        (flags & 8) !== 0 || packed === 0xffffffff || v.getUint32(22, true) === 0xffffffff;
      this.crcs.push(unusable ? undefined : v.getUint32(14, true));
      this.skip = v.getUint16(26, true) + v.getUint16(28, true) + (unusable ? 0 : packed);
      if (unusable) this.done = true;
    }
  }
}

const notABackup = () => new BackupError('This file is not a Minutelle backup.');

/**
 * Reads and fully validates a backup, streaming. Memory holds one read chunk, `backup.json`, and
 * the unzipper's buffers; attachments go straight to `staging`. Throws `BackupError` with a
 * message safe to show, and the caller removes whatever was staged. Rejects unexpected entries
 * (bad names, `../`, repeated names), entries without declared sizes, oversize entries and totals
 * (checked on the bytes actually produced, not only on declared sizes), truncated files, and rows
 * that reference files the archive does not hold. Files no row references are removed again.
 */
export async function readArchiveStream(
  source: ByteSource,
  staging: StagingArea,
): Promise<ParsedBackup> {
  let failure: unknown = null;
  let count = 0;
  let total = 0;
  let json: Uint8Array | null = null;
  const seen = new Set<string>();
  const staged = new Set<string>();
  let open: StagedWriter | null = null;

  const scanner = new CrcScanner();
  let entryIndex = 0;
  const unzip = new Unzip();
  unzip.register(UnzipInflate);
  unzip.onfile = (file) => {
    if (failure) return;
    const name = file.name;
    const expectedCrc = scanner.crcs[entryIndex];
    entryIndex += 1;
    try {
      if (name.endsWith('/')) {
        // Folders hold nothing (a deflated empty folder takes 2 bytes). One without declared sizes,
        // or with a large packed size, is refused: it is never started, so fflate would keep its
        // bytes in memory.
        if (file.originalSize !== 0 || file.size === undefined || file.size > 64) {
          throw notABackup();
        }
        return;
      }
      count += 1;
      if (count > LIMITS.entries) throw new BackupError('This backup has too many files.');
      const isJson = name === BACKUP_JSON_NAME;
      if (!isJson && !isSafeAttachmentPath(name)) {
        throw new BackupError('This backup holds a file in an unexpected place.');
      }
      // Compared in lower case: phones usually ignore case in file names.
      if (seen.has(name.toLowerCase())) throw new BackupError('This backup holds a file twice.');
      seen.add(name.toLowerCase());
      // Sizes must come first. Without them a stream cannot tell where an entry ends.
      const declared = file.originalSize;
      if (declared === undefined) throw notABackup();
      const max = isJson ? LIMITS.jsonBytes : LIMITS.attachmentBytes;
      if (declared > max) throw new BackupError('This backup holds a file that is too large.');
      if (total + declared > LIMITS.totalBytes) throw new BackupError('This backup is too large.');

      if (expectedCrc === undefined) throw notABackup();
      const parts: Uint8Array[] = [];
      let received = 0;
      let crc = 0;
      const writer = isJson ? null : staging.open(name);
      open = writer;
      file.ondata = (err, chunk, final) => {
        if (failure) return;
        try {
          if (err) throw notABackup();
          // Declared sizes can be wrong; check what is really produced.
          received += chunk.length;
          total += chunk.length;
          crc = crc32(chunk, crc);
          if (received > max) throw new BackupError('This backup holds a file that is too large.');
          if (total > LIMITS.totalBytes) throw new BackupError('This backup is too large.');
          if (writer) writer.write(chunk);
          else parts.push(chunk.slice());
          if (!final) return;
          if (received !== declared || crc !== expectedCrc) throw notABackup();
          if (writer) {
            writer.close();
            open = null;
            staged.add(name);
          } else {
            json = new Uint8Array(received);
            let at = 0;
            for (const part of parts) {
              json.set(part, at);
              at += part.length;
            }
          }
        } catch (e) {
          failure = e;
          file.terminate();
        }
      };
      file.start();
    } catch (e) {
      // Keep the first error: for an unknown compression method fflate reports it through
      // `ondata` (which records a BackupError) and then throws a TypeError from `start`.
      failure = failure ?? e;
    }
  };

  const push = (chunk: Uint8Array, final: boolean) => {
    try {
      scanner.feed(chunk); // before fflate sees it, so an entry's CRC is known when it starts
      unzip.push(chunk, final);
    } catch (e) {
      throw failure ?? (e instanceof BackupError ? e : notABackup());
    }
    if (failure) throw failure;
  };

  try {
    let read = 0;
    for (;;) {
      const chunk = await source.read(READ_CHUNK);
      if (chunk.length === 0) break;
      read += chunk.length;
      if (read > LIMITS.archiveBytes) assertArchiveSize(read);
      for (let i = 0; i < chunk.length; i += PUSH_SLICE) {
        push(chunk.subarray(i, i + PUSH_SLICE), false);
      }
    }
    push(new Uint8Array(0), true); // fails if an entry was cut short
    const jsonBytes = json as Uint8Array | null; // set by the callbacks above
    if (!jsonBytes) throw notABackup();
    const data = parseBackupJson(strFromU8(jsonBytes));

    const files = referencedAttachments(data);
    const wanted = new Set(files);
    for (const path of files) {
      if (!staged.has(path)) {
        throw new BackupError('The backup is missing one of its photos or attachments.');
      }
    }
    for (const path of staged) if (!wanted.has(path)) staging.remove(path);
    return { data, files };
  } finally {
    const leftover = open as StagedWriter | null;
    if (leftover) {
      try {
        leftover.close();
      } catch {
        // Best effort.
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Summary

export type BackupSummary = {
  children: number;
  services: number;
  sessions: number;
  contacts: number;
  photos: number;
};

export function summarizeBackup(data: BackupData): BackupSummary {
  return {
    children: data.children.length,
    services: data.services.length,
    sessions: data.sessions.length,
    contacts: data.contacts.length,
    photos: referencedAttachments(data).length,
  };
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** For example "1 child, 4 services, 120 sessions, 9 contacts, 12 photos". */
export function formatSummary(s: BackupSummary): string {
  return [
    plural(s.children, 'child', 'children'),
    plural(s.services, 'service'),
    plural(s.sessions, 'session'),
    plural(s.contacts, 'contact'),
    plural(s.photos, 'photo'),
  ].join(', ');
}
