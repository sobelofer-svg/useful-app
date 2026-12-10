import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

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
export const REMINDER_TITLE = 'IEP Tracker';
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

/** Current permission without prompting. */
export async function getReminderPermission(): Promise<PermissionState> {
  const p = await Notifications.getPermissionsAsync();
  return p.granted ? 'granted' : 'denied';
}

/** Android only: the reminder's channel. Android 13+ shows no permission prompt until one exists. */
async function ensureReminderChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL_ID, {
    name: 'Weekly reminder',
    importance: AndroidImportance.DEFAULT,
  });
}

/** Asks for permission if the system still allows a prompt. */
export async function requestReminderPermission(): Promise<PermissionState> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return 'granted';
  if (!current.canAskAgain) return 'denied';
  await ensureReminderChannel();
  const next = await Notifications.requestPermissionsAsync();
  return next.granted ? 'granted' : 'denied';
}

/**
 * Replaces any existing reminder with ONE local weekly notification. Local only: no push token.
 * Throws if scheduling fails; callers must not store "enabled" in that case.
 */
export async function scheduleWeeklyReminder(day: Weekday, time: string): Promise<void> {
  const t = parseReminderTime(time);
  if (!t) throw new Error('Invalid reminder time');
  await ensureReminderChannel();
  await Notifications.cancelScheduledNotificationAsync(REMINDER_ID);
  await Notifications.scheduleNotificationAsync({
    identifier: REMINDER_ID,
    content: { title: REMINDER_TITLE, body: REMINDER_BODY },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
      weekday: day,
      hour: t.hour,
      minute: t.minute,
      channelId: REMINDER_CHANNEL_ID,
    },
  });
}

export async function cancelReminder(): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(REMINDER_ID);
}

export async function cancelAllNotifications(): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
}

export type ReminderChangeResult = 'ok' | 'denied' | 'error';

/**
 * Applies a new reminder state: turning on asks for permission and schedules; turning off cancels;
 * changing day/time while on reschedules. Stores the settings only if everything succeeded.
 */
export async function applyReminder(
  repos: Repositories,
  next: ReminderSettings,
): Promise<ReminderChangeResult> {
  try {
    if (next.enabled) {
      if ((await requestReminderPermission()) !== 'granted') return 'denied';
      await scheduleWeeklyReminder(next.day, next.time);
    } else {
      await cancelReminder();
    }
    writeReminderSettings(repos, next);
    return 'ok';
  } catch {
    return 'error';
  }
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

/**
 * Brings the scheduled notification in line with the stored settings (after an import): schedules
 * when on, cancels when off. 'denied' means the system permission is missing.
 */
export async function syncReminderWithSettings(
  repos: Repositories,
): Promise<ReminderChangeResult | 'off'> {
  try {
    const s = readReminderSettings(repos);
    if (!s.enabled) {
      await cancelReminder();
      return 'off';
    }
    if ((await requestReminderPermission()) !== 'granted') return 'denied';
    await scheduleWeeklyReminder(s.day, s.time);
    return 'ok';
  } catch {
    return 'error';
  }
}

/**
 * On app start: if the reminder is on and permission is already granted, schedule it again. The
 * fixed identifier makes this idempotent, and it repairs a reminder the system dropped. Never
 * prompts and never throws.
 */
export async function rescheduleReminderOnStart(repos: Repositories): Promise<void> {
  try {
    const s = readReminderSettings(repos);
    if (!s.enabled) return;
    if ((await getReminderPermission()) !== 'granted') return;
    await scheduleWeeklyReminder(s.day, s.time);
  } catch {
    // Best effort; Settings shows the state and lets the user retry.
  }
}
