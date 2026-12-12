/** Web: same settings helpers as the phone version, with every notification call a no-op. */
import type { Repositories } from '@/db/repositories';

/** Weekday uses the expo-notifications convention: 1 = Sunday ... 7 = Saturday. */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const WEEKDAYS: readonly { value: Weekday; label: string; full: string }[] = [
  { value: 1, label: 'Sun', full: 'Sunday' },
  { value: 2, label: 'Mon', full: 'Monday' },
  { value: 3, label: 'Tue', full: 'Tuesday' },
  { value: 4, label: 'Wed', full: 'Wednesday' },
  { value: 5, label: 'Thu', full: 'Thursday' },
  { value: 6, label: 'Fri', full: 'Friday' },
  { value: 7, label: 'Sat', full: 'Saturday' },
];

export const REMINDER_ID = 'weekly-log-reminder';
export const REMINDER_CHANNEL_ID = 'reminders';
export const REMINDER_TITLE = 'Minutelle';
/** Neutral copy; never includes the child's name or any numbers. */
export const REMINDER_BODY = "Time to log this week's sessions";

export type ReminderSettings = { enabled: boolean; day: Weekday; time: string };

export const DEFAULT_REMINDER: ReminderSettings = { enabled: false, day: 6, time: '16:00' };

/** Parses "HH:mm" (24 hour). Returns null for anything else. */
export function parseReminderTime(value: string): { hour: number; minute: number } | null {
  const m = /^(\d{2}):(\d{2})$/.exec(value);
  if (!m) return null;
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  return hour <= 23 && minute <= 59 ? { hour, minute } : null;
}

export const formatReminderTime = (hour: number, minute: number) =>
  `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

/** Display text in the device's 12 or 24 hour style, e.g. "4:00 PM". */
export function displayReminderTime(time: string): string {
  const t = parseReminderTime(time) ?? parseReminderTime(DEFAULT_REMINDER.time)!;
  return new Date(2000, 0, 1, t.hour, t.minute).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export const isWeekday = (n: number): n is Weekday => Number.isInteger(n) && n >= 1 && n <= 7;

/** Reads stored settings, falling back to defaults for missing or corrupt values. */
export function readReminderSettings(repos: Repositories): ReminderSettings {
  const day = Number(repos.setting.get('reminderDay'));
  const time = repos.setting.get('reminderTime') ?? '';
  return {
    enabled: repos.setting.get('reminderEnabled') === 'true',
    day: isWeekday(day) ? day : DEFAULT_REMINDER.day,
    time: parseReminderTime(time) ? time : DEFAULT_REMINDER.time,
  };
}

export function writeReminderSettings(repos: Repositories, s: ReminderSettings): void {
  repos.transaction((r) => {
    r.setting.set('reminderEnabled', String(s.enabled));
    r.setting.set('reminderDay', String(s.day));
    r.setting.set('reminderTime', s.time);
  });
}

export type PermissionState = 'granted' | 'denied';

/** Web: notifications are not offered, so there is never a permission to read. */
export async function getReminderPermission(): Promise<PermissionState> {
  return 'denied';
}

export async function requestReminderPermission(): Promise<PermissionState> {
  return 'denied';
}

export async function scheduleWeeklyReminder(_day: Weekday, _time: string): Promise<void> {}

export async function cancelReminder(): Promise<void> {}

export async function cancelAllNotifications(): Promise<void> {}

export type ReminderChangeResult = 'ok' | 'denied' | 'error';

/** Web: reminders cannot be turned on. Settings hides them. */
export async function applyReminder(
  _repos: Repositories,
  _next: ReminderSettings,
): Promise<ReminderChangeResult> {
  return 'error';
}

/**
 * Reminder settings found in a backup, merged over `current` for any missing or invalid value.
 * Returns null when the backup holds no reminder settings. Consent and app lock are never read.
 */
export function reminderFromBackup(
  settings: readonly { key: string; value: string }[],
  current: ReminderSettings,
): ReminderSettings | null {
  const get = (key: string) => settings.find((s) => s.key === key)?.value;
  const enabled = get('reminderEnabled');
  const day = get('reminderDay');
  const time = get('reminderTime');
  if (enabled === undefined && day === undefined && time === undefined) return null;
  return {
    enabled: enabled === undefined ? current.enabled : enabled === 'true',
    day: day !== undefined && isWeekday(Number(day)) ? (Number(day) as Weekday) : current.day,
    time: time !== undefined && parseReminderTime(time) ? time : current.time,
  };
}

/** Web: nothing is scheduled, so there is nothing to bring in line. */
export async function syncReminderWithSettings(
  _repos: Repositories,
): Promise<ReminderChangeResult | 'off'> {
  return 'off';
}

export async function rescheduleReminderOnStart(_repos: Repositories): Promise<void> {}
