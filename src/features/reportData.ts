import type { Child, Contact, Service, Session } from '@/db/schema';
import { isValidYmd } from '@/lib/dates';
import {
  iepToDateRange,
  lastMonthRange,
  summarizeServices,
  thisMonthRange,
  toDayNumber,
  type DateRange,
  type SessionStatus,
} from '@/lib/minutes';

import { contactTypeLabel } from './contactForm';

export type RangeChoice = 'this_month' | 'last_month' | 'iep_to_date' | 'custom';

export const RANGE_OPTIONS: readonly { value: RangeChoice; label: string }[] = [
  { value: 'this_month', label: 'This month' },
  { value: 'last_month', label: 'Last month' },
  { value: 'iep_to_date', label: 'IEP to date' },
  { value: 'custom', label: 'Custom' },
];

export const START_AFTER_END_MESSAGE = 'Start date must be on or before the end date.';
export const IEP_NOT_STARTED_MESSAGE = 'The IEP start date has not been reached yet.';

/** Returns an error message, or null when `start` and `end` are valid dates with start <= end. */
export function validateCustomRange(start: string, end: string): string | null {
  if (!isValidYmd(start)) return 'Enter a valid start date.';
  if (!isValidYmd(end)) return 'Enter a valid end date.';
  if (toDayNumber(start) > toDayNumber(end)) return START_AFTER_END_MESSAGE;
  return null;
}

export type RangeResolution =
  | { status: 'ok'; range: DateRange }
  | { status: 'iep_not_started' }
  | { status: 'invalid'; error: string };

export function resolveRange(
  choice: RangeChoice,
  child: Pick<Child, 'iepStartDate' | 'iepEndDate'>,
  today: string,
  custom: DateRange,
): RangeResolution {
  switch (choice) {
    case 'this_month':
      return { status: 'ok', range: thisMonthRange(today) };
    case 'last_month':
      return { status: 'ok', range: lastMonthRange(today) };
    case 'iep_to_date': {
      const range = iepToDateRange(child, today);
      return range ? { status: 'ok', range } : { status: 'iep_not_started' };
    }
    case 'custom': {
      const error = validateCustomRange(custom.start, custom.end);
      return error ? { status: 'invalid', error } : { status: 'ok', range: custom };
    }
  }
}

export type ReportRow = {
  serviceId: number;
  serviceName: string;
  provider: string | null;
  setting: string | null;
  promisedMinutes: number;
  deliveredMinutes: number;
  deliveredCount: number;
  partialMinutes: number;
  partialCount: number;
  missedCount: number;
};

export type ReportEntry =
  | {
      kind: 'session';
      key: string;
      date: string;
      serviceName: string;
      status: SessionStatus;
      minutes: number;
      note: string | null;
      photoPath: string | null;
    }
  | {
      kind: 'contact';
      key: string;
      date: string;
      typeLabel: string;
      person: string | null;
      note: string;
      photoPath: string | null;
    };

export type ReportData = {
  childName: string;
  iepStartDate: string;
  iepEndDate: string;
  range: DateRange;
  rows: ReportRow[];
  /** True when the child has any service at all, archived or not (picks the empty-state wording). */
  hasServices: boolean;
  /** Sessions and contacts inside the range, oldest first. */
  entries: ReportEntry[];
  /** Records skipped because a date, status or minutes value was malformed. */
  invalidCount: number;
};

const STATUSES: readonly string[] = ['delivered', 'partial', 'missed'];

export const invalidNote = (n: number) =>
  `${n} ${n === 1 ? 'entry' : 'entries'} could not be read and ${n === 1 ? 'was' : 'were'} left out.`;

/**
 * Builds the numbers and dated entries shared by the on-screen summary and the PDF. Reports
 * minutes promised and minutes logged only; it never derives a difference between them.
 */
export function buildReportData(input: {
  child: Child;
  services: Service[];
  sessions: Session[];
  contacts: Contact[];
  range: DateRange;
}): ReportData {
  const { child, services, sessions, contacts, range } = input;
  const iep = { iepStartDate: child.iepStartDate, iepEndDate: child.iepEndDate };

  // A service with an unreadable start or end date cannot be prorated: leave it out and count it.
  let invalidCount = 0;
  const readableServices = services.filter((s) => {
    const ok = isValidYmd(s.startDate) && (!s.endDate || isValidYmd(s.endDate));
    if (!ok) invalidCount += 1;
    return ok;
  });
  const summaries = summarizeServices(readableServices, sessions, range, iep);
  const rows: ReportRow[] = summaries.map((s) => ({
    serviceId: s.service.id,
    serviceName: s.service.name,
    provider: s.service.provider?.trim() || null,
    setting: s.service.setting?.trim() || null,
    promisedMinutes: s.promisedMinutes,
    deliveredMinutes: s.deliveredMinutes,
    deliveredCount: s.deliveredCount,
    partialMinutes: s.partialMinutes,
    partialCount: s.partialCount,
    missedCount: s.missedCount,
  }));
  // Malformed rows of every known service count, including archived services left out of `rows`.
  const serviceIds = new Set(services.map((s) => s.id));

  const names = new Map(services.map((s) => [s.id, s.name]));
  const entries: ReportEntry[] = [];
  const inRange = (d: string) => d >= range.start && d <= range.end;

  for (const s of sessions) {
    if (!serviceIds.has(s.serviceId)) continue;
    const readable =
      isValidYmd(s.date) &&
      STATUSES.includes(s.status) &&
      (s.status === 'missed' || (Number.isFinite(s.minutes) && s.minutes >= 0));
    if (!readable) {
      invalidCount += 1;
      continue;
    }
    if (!inRange(s.date)) continue;
    entries.push({
      kind: 'session',
      key: `s${s.id}`,
      date: s.date,
      serviceName: names.get(s.serviceId) ?? 'Service',
      status: s.status,
      minutes: s.minutes,
      note: s.note,
      photoPath: s.photoPath,
    });
  }
  for (const c of contacts) {
    if (!isValidYmd(c.date)) {
      invalidCount += 1;
      continue;
    }
    if (!inRange(c.date)) continue;
    entries.push({
      kind: 'contact',
      key: `c${c.id}`,
      date: c.date,
      typeLabel: contactTypeLabel(c.type),
      person: c.person,
      note: c.note,
      photoPath: c.attachmentPath,
    });
  }
  // Oldest first; ties keep sessions before contacts, then key order for a stable result.
  entries.sort((a, b) =>
    a.date !== b.date
      ? a.date < b.date
        ? -1
        : 1
      : a.kind !== b.kind
        ? a.kind === 'session'
          ? -1
          : 1
        : Number(a.key.slice(1)) - Number(b.key.slice(1)),
  );

  return {
    childName: child.name,
    iepStartDate: child.iepStartDate,
    iepEndDate: child.iepEndDate,
    range,
    rows,
    hasServices: services.length > 0,
    entries,
    invalidCount,
  };
}
