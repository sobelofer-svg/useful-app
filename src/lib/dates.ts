import { addDays, roundMinutes } from './minutes';

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

/** Local calendar date as `YYYY-MM-DD` (never UTC, so evenings don't roll to tomorrow). */
export function toYmd(d: Date): string {
  return `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayYmd(now: Date = new Date()): string {
  return toYmd(now);
}

/** `YYYY-MM-DD` to a Date at local noon (safe against DST edges). */
export function fromYmd(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

export function isValidYmd(ymd: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return false;
  return toYmd(fromYmd(ymd)) === ymd;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Dec 4, 2026". Pure string formatting so output is identical on every device and in tests. */
export function formatYmd(ymd: string): string {
  if (!isValidYmd(ymd)) return ymd;
  const [y, m, d] = ymd.split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}

/** Default IEP end suggested in setup: one year minus a day after the start. */
export function defaultIepEnd(start: string): string {
  return isValidYmd(start) ? addDays(start, 364) : start;
}

/** Whole minutes for display. Pass the unrounded value; this is the only rounding step. */
export function formatMinutes(n: number): string {
  return roundMinutes(n).toLocaleString('en-US');
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** "December 2026" for a `YYYY-MM-DD` date (or `YYYY-MM`). */
export function formatMonthYear(ymd: string): string {
  const m = /^(\d{4})-(\d{2})/.exec(ymd);
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) return ymd;
  return `${MONTH_NAMES[Number(m[2]) - 1]} ${m[1]}`;
}
