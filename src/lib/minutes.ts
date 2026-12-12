/**
 * Pure minute math. No I/O, no clock access, no time zones.
 *
 * - All dates are local `YYYY-MM-DD` strings. Arithmetic uses UTC day numbers internally so
 *   DST never shifts a day.
 * - Ranges are inclusive on both ends.
 * - This module reports facts only: minutes promised, minutes logged, counts of sessions
 *   not logged as delivered. It deliberately never computes a difference.
 */

export type Frequency = 'week' | 'month' | 'iep_period';
export type SessionStatus = 'delivered' | 'partial' | 'missed';

/** Inclusive date range of `YYYY-MM-DD` strings. */
export interface DateRange {
  start: string;
  end: string;
}

export interface IepPeriod {
  iepStartDate: string;
  iepEndDate: string;
}

export interface MinutesService {
  id?: number;
  minutesRequired: number;
  frequency: Frequency;
  startDate: string;
  endDate?: string | null;
  archived?: boolean;
}

export interface MinutesSession {
  serviceId?: number;
  date: string;
  status: SessionStatus;
  minutes: number;
}

export interface LoggedSummary {
  /** Minutes from sessions with status `delivered` or `partial`. */
  loggedMinutes: number;
  deliveredMinutes: number;
  partialMinutes: number;
  deliveredCount: number;
  partialCount: number;
  /** Number of sessions logged as missed. Their minutes are never converted or summed. */
  missedCount: number;
  /** Rows skipped because the date, status or minutes were malformed. Surface this in the UI. */
  invalidCount: number;
}

export interface ServiceSummary extends LoggedSummary {
  promisedMinutes: number;
}

// ---------------------------------------------------------------- date helpers

const YMD = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Days since 1970-01-01 for a `YYYY-MM-DD` string. Throws on malformed or impossible dates. */
export function toDayNumber(ymd: string): number {
  const m = YMD.exec(ymd);
  if (!m) throw new Error(`Invalid date: ${ymd}`);
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const ms = Date.UTC(y, mo - 1, d);
  const check = new Date(ms);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) {
    throw new Error(`Invalid date: ${ymd}`);
  }
  return ms / 86_400_000;
}

export function fromDayNumber(n: number): string {
  const d = new Date(n * 86_400_000);
  const y = String(d.getUTCFullYear()).padStart(4, '0');
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDays(ymd: string, days: number): string {
  return fromDayNumber(toDayNumber(ymd) + days);
}

/** Inclusive number of days from start to end; 0 when end is before start. */
export function daysInclusive(start: string, end: string): number {
  return Math.max(0, toDayNumber(end) - toDayNumber(start) + 1);
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month1to12: number): number {
  return new Date(Date.UTC(year, month1to12, 0)).getUTCDate();
}

/** Month range (first to last day) containing the given date. */
export function monthRange(ymd: string): DateRange {
  toDayNumber(ymd);
  const y = Number(ymd.slice(0, 4));
  const m = Number(ymd.slice(5, 7));
  const mm = String(m).padStart(2, '0');
  return {
    start: `${ymd.slice(0, 4)}-${mm}-01`,
    end: `${ymd.slice(0, 4)}-${mm}-${String(daysInMonth(y, m)).padStart(2, '0')}`,
  };
}

export function thisMonthRange(today: string): DateRange {
  return monthRange(today);
}

export function lastMonthRange(today: string): DateRange {
  return monthRange(addDays(monthRange(today).start, -1));
}

/**
 * IEP start through today, or through the IEP end if it has already passed. Returns `null`
 * (an explicit empty marker, never an inverted range) when today is before the IEP start.
 */
export function iepToDateRange(iep: IepPeriod, today: string): DateRange | null {
  if (toDayNumber(today) < toDayNumber(iep.iepStartDate)) return null;
  const end = toDayNumber(today) < toDayNumber(iep.iepEndDate) ? today : iep.iepEndDate;
  return { start: iep.iepStartDate, end };
}

/** Intersection of ranges, or null if they do not overlap. */
function intersect(a: DateRange, b: DateRange): DateRange | null {
  const start = toDayNumber(a.start) >= toDayNumber(b.start) ? a.start : b.start;
  const end = toDayNumber(a.end) <= toDayNumber(b.end) ? a.end : b.end;
  return toDayNumber(start) <= toDayNumber(end) ? { start, end } : null;
}

/** Least common multiple of every possible month length (28, 29, 30, 31). */
const MONTH_LCM = 377_580;

/**
 * The one rounding rule for showing minutes: nearest whole minute, halves up. Every screen,
 * PDF and progress bar must round through this (directly or via `formatMinutes`) exactly once,
 * on the unrounded value from this module. Never round a value that was already rounded.
 */
export function roundMinutes(n: number): number {
  return Math.round(n);
}

// -------------------------------------------------------------------- promised

/**
 * Minutes promised for `range`, prorated to the days that fall inside the service's active
 * dates (startDate..endDate, open-ended when endDate is empty) and to the IEP period.
 *
 * - `week`: minutesRequired * activeDays / 7.
 * - `month`: per calendar month, minutesRequired * activeDaysInMonth / daysInThatMonth.
 * - `iep_period`: minutesRequired * activeDays / total days of the IEP period.
 * - Days outside the IEP period never count, so promised minutes there are 0.
 *
 * The `archived` flag does not change the math: an archived service still has promised minutes
 * for past ranges (use `endDate` to stop a service).
 *
 * The result is NOT rounded. It is computed as one integer numerator over one integer
 * denominator and a single final division, so it is the nearest double to the exact rational
 * value. Exact halves (e.g. 0.5) are therefore represented exactly, and values within 1/(2*den)
 * of a half never cross it, so `roundMinutes` on this result equals rounding the exact value.
 * Round only at display time, with `roundMinutes` / `formatMinutes`.
 */
export function promisedMinutes(service: MinutesService, range: DateRange, iep: IepPeriod): number {
  if (service.minutesRequired <= 0) return 0;
  const active: DateRange = { start: service.startDate, end: service.endDate || '9999-12-31' };
  const period: DateRange = { start: iep.iepStartDate, end: iep.iepEndDate };
  const inActive = intersect(range, active);
  // Every frequency is clipped to the IEP period: nothing is promised outside it.
  const window = inActive && intersect(inActive, period);
  if (!window) return 0;

  switch (service.frequency) {
    case 'week':
      return (service.minutesRequired * daysInclusive(window.start, window.end)) / 7;
    case 'month': {
      // Sum of minutesRequired * daysInMonthPart / daysInThatMonth, kept as an exact integer
      // numerator over MONTH_LCM (summing float fractions would add error that can flip a .5).
      let units = 0;
      let cursor = monthRange(window.start);
      for (;;) {
        const part = intersect(window, cursor);
        if (part) {
          const dim = daysInclusive(cursor.start, cursor.end);
          units += daysInclusive(part.start, part.end) * (MONTH_LCM / dim);
        }
        if (toDayNumber(cursor.end) >= toDayNumber(window.end)) break;
        cursor = monthRange(addDays(cursor.end, 1));
      }
      return (service.minutesRequired * units) / MONTH_LCM;
    }
    case 'iep_period': {
      const total = daysInclusive(period.start, period.end);
      if (total === 0) return 0;
      return (service.minutesRequired * daysInclusive(window.start, window.end)) / total;
    }
    default: {
      const unreachable: never = service.frequency;
      void unreachable;
      return 0;
    }
  }
}

// ---------------------------------------------------------------------- logged

/** Totals for sessions whose date is inside `range`. Missed sessions are counted only. */
export function loggedSummary(sessions: MinutesSession[], range: DateRange): LoggedSummary {
  const out: LoggedSummary = {
    loggedMinutes: 0,
    deliveredMinutes: 0,
    partialMinutes: 0,
    deliveredCount: 0,
    partialCount: 0,
    missedCount: 0,
    invalidCount: 0,
  };
  const lo = toDayNumber(range.start);
  const hi = toDayNumber(range.end);
  for (const s of sessions) {
    let d: number;
    try {
      d = toDayNumber(s.date);
    } catch {
      out.invalidCount += 1;
      continue;
    }
    const known = s.status === 'delivered' || s.status === 'partial' || s.status === 'missed';
    const minutesOk = s.status === 'missed' || (Number.isFinite(s.minutes) && s.minutes >= 0);
    if (!known || !minutesOk) {
      out.invalidCount += 1;
      continue;
    }
    if (d < lo || d > hi) continue;
    if (s.status === 'delivered') {
      out.deliveredCount += 1;
      out.deliveredMinutes += s.minutes;
    } else if (s.status === 'partial') {
      out.partialCount += 1;
      out.partialMinutes += s.minutes;
    } else {
      // status === 'missed'
      out.missedCount += 1;
    }
  }
  out.loggedMinutes = out.deliveredMinutes + out.partialMinutes;
  return out;
}

// --------------------------------------------------------------------- summary

/** Promised plus logged numbers for one service. `sessions` must belong to this service. */
export function summarizeService(
  service: MinutesService,
  sessions: MinutesSession[],
  range: DateRange,
  iep: IepPeriod,
): ServiceSummary {
  return {
    promisedMinutes: promisedMinutes(service, range, iep),
    ...loggedSummary(sessions, range),
  };
}

/**
 * Per-service summaries. Sessions are matched by `serviceId`. An archived service is included
 * only if it has promised minutes or any sessions in the range, so past reports stay complete
 * while current lists stay clean. Order of `services` is preserved.
 */
export function summarizeServices<S extends MinutesService & { id: number }>(
  services: S[],
  sessions: MinutesSession[],
  range: DateRange,
  iep: IepPeriod,
): ({ service: S } & ServiceSummary)[] {
  const out: ({ service: S } & ServiceSummary)[] = [];
  for (const service of services) {
    const own = sessions.filter((s) => s.serviceId === service.id);
    const summary = summarizeService(service, own, range, iep);
    const hasData =
      summary.promisedMinutes > 0 ||
      summary.deliveredCount + summary.partialCount + summary.missedCount > 0;
    if (service.archived && !hasData) continue;
    out.push({ service, ...summary });
  }
  return out;
}
