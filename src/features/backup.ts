import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';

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
import { isSafeAttachmentPath } from '@/lib/attachments';

/**
 * Backup file format: a zip (extension `.ieptracker`) holding `backup.json` and
 * `attachments/<name>` files. Pure functions only; device file access is in `backupFiles.ts`.
 */
export const BACKUP_SCHEMA_VERSION = 1;
export const BACKUP_JSON_NAME = 'backup.json';
export const BACKUP_EXTENSION = 'ieptracker';

/**
 * Size limits protect the phone from a huge or crafted file. Export enforces the same numbers, so
 * a backup this app creates can always be imported. fflate zips and unzips in memory, so peak use
 * is about twice the backup size (photos plus archive on export, archive plus entries on import);
 * 64 MB keeps that near 130 MB, inside the heap a low-end Android phone leaves free.
 * `archiveBytes` leaves room above `totalBytes` for zip headers (about 100 bytes per entry, at
 * most `entries`).
 */
export const LIMITS = {
  archiveBytes: 72 * 1024 * 1024,
  totalBytes: 64 * 1024 * 1024,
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

/**
 * Zips `backup.json` plus the attachment files. Throws if a referenced file is missing, or if the
 * result would exceed LIMITS (the same checks `readArchive` applies), before anything is written.
 */
export function createArchive(
  data: BackupData,
  files: ReadonlyMap<string, Uint8Array>,
): Uint8Array {
  assertRowCounts(data);
  const json = strToU8(JSON.stringify(data));
  const paths = referencedAttachments(data);
  const sizes: number[] = [json.length];
  for (const path of paths) {
    const bytes = files.get(path);
    if (!bytes) throw new BackupError('An attachment file is missing.');
    sizes.push(bytes.length);
  }
  if (json.length > LIMITS.jsonBytes) throw new BackupError(TOO_LARGE);
  assertFileSizes(sizes.slice(1), json.length);
  const zippable: Zippable = { [BACKUP_JSON_NAME]: json };
  for (const path of paths) {
    // Photos are already compressed; store them as they are.
    zippable[path] = [files.get(path)!, { level: 0 }];
  }
  const archive = zipSync(zippable, { level: 6 });
  if (archive.length > LIMITS.archiveBytes) throw new BackupError(TOO_LARGE);
  return archive;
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
  /** Only files that rows reference, keyed by relative path (`attachments/<name>`). */
  files: Map<string, Uint8Array>;
};

/** Import check on the file's size, done before the file is read into memory. */
export function assertArchiveSize(size: number): void {
  if (size > LIMITS.archiveBytes) {
    throw new BackupError(
      `This backup file is too large to import (${megabytes(size)} MB; the limit is ${megabytes(
        LIMITS.archiveBytes,
      )} MB).`,
    );
  }
}

/**
 * Unzips and fully validates a backup before anything is written. Throws `BackupError` with a
 * message safe to show. Rejects unexpected entries (bad names, `../`), oversize entries, and
 * rows that reference files the archive does not hold.
 */
export function readArchive(bytes: Uint8Array): ParsedBackup {
  assertArchiveSize(bytes.length);
  let count = 0;
  let total = 0;
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(bytes, {
      filter(file) {
        if (file.name.endsWith('/')) return false; // folder entries hold nothing
        count += 1;
        if (count > LIMITS.entries) throw new BackupError('This backup has too many files.');
        const isJson = file.name === BACKUP_JSON_NAME;
        if (!isJson && !isSafeAttachmentPath(file.name)) {
          throw new BackupError('This backup holds a file in an unexpected place.');
        }
        const max = isJson ? LIMITS.jsonBytes : LIMITS.attachmentBytes;
        if (file.originalSize > max)
          throw new BackupError('This backup holds a file that is too large.');
        total += file.originalSize;
        if (total > LIMITS.totalBytes) throw new BackupError('This backup is too large.');
        return true;
      },
    });
  } catch (e) {
    if (e instanceof BackupError) throw e;
    throw new BackupError('This file is not a Minutelle backup.');
  }

  const json = entries[BACKUP_JSON_NAME];
  if (!json) throw new BackupError('This file is not a Minutelle backup.');
  // Declared sizes can be wrong; check what was really produced.
  if (json.length > LIMITS.jsonBytes)
    throw new BackupError('This backup holds a file that is too large.');
  const data = parseBackupJson(strFromU8(json));

  const files = new Map<string, Uint8Array>();
  for (const path of referencedAttachments(data)) {
    const file = entries[path];
    if (!file) throw new BackupError('The backup is missing one of its photos or attachments.');
    if (file.length > LIMITS.attachmentBytes) {
      throw new BackupError('This backup holds a file that is too large.');
    }
    files.set(path, file);
  }
  return { data, files };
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
