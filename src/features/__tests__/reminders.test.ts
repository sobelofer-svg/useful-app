import * as Notifications from 'expo-notifications';

import { makeRepos } from '@/test/makeRepos';

import {
  DEFAULT_REMINDER,
  REMINDER_BODY,
  REMINDER_ID,
  applyReminder,
  formatReminderTime,
  parseReminderTime,
  readReminderSettings,
  reminderFromBackup,
  rescheduleReminderOnStart,
  syncReminderWithSettings,
} from '../reminders';

jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { WEEKLY: 'weekly' },
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn().mockResolvedValue('id'),
  cancelScheduledNotificationAsync: jest.fn().mockResolvedValue(undefined),
  cancelAllScheduledNotificationsAsync: jest.fn().mockResolvedValue(undefined),
  setNotificationChannelAsync: jest.fn().mockResolvedValue(null),
}));

const N = jest.mocked(Notifications);
const perm = (granted: boolean, canAskAgain = true) =>
  ({ granted, canAskAgain }) as Notifications.NotificationPermissionsStatus;

beforeEach(() => jest.clearAllMocks());

describe('time helpers', () => {
  it('parses and formats HH:mm', () => {
    expect(parseReminderTime('07:05')).toEqual({ hour: 7, minute: 5 });
    expect(parseReminderTime('24:00')).toBeNull();
    expect(parseReminderTime('7:5')).toBeNull();
    expect(formatReminderTime(7, 5)).toBe('07:05');
  });
});

describe('readReminderSettings', () => {
  it('uses defaults, then stored values, ignoring corrupt ones', () => {
    const repos = makeRepos();
    expect(readReminderSettings(repos)).toEqual(DEFAULT_REMINDER);
    repos.setting.set('reminderEnabled', 'true');
    repos.setting.set('reminderDay', '2');
    repos.setting.set('reminderTime', '08:30');
    expect(readReminderSettings(repos)).toEqual({ enabled: true, day: 2, time: '08:30' });
    repos.setting.set('reminderDay', '9');
    repos.setting.set('reminderTime', 'soon');
    expect(readReminderSettings(repos)).toMatchObject({ day: DEFAULT_REMINDER.day });
    expect(readReminderSettings(repos).time).toBe(DEFAULT_REMINDER.time);
  });
});

describe('applyReminder', () => {
  it('requests permission, schedules one weekly notification and persists', async () => {
    const repos = makeRepos();
    N.getPermissionsAsync.mockResolvedValue(perm(false));
    N.requestPermissionsAsync.mockResolvedValue(perm(true));
    const r = await applyReminder(repos, { enabled: true, day: 3, time: '18:45' });
    expect(r).toBe('ok');
    expect(N.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
    expect(N.scheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        identifier: REMINDER_ID,
        content: expect.objectContaining({ body: REMINDER_BODY }),
        trigger: expect.objectContaining({ type: 'weekly', weekday: 3, hour: 18, minute: 45 }),
      }),
    );
    expect(readReminderSettings(repos)).toEqual({ enabled: true, day: 3, time: '18:45' });
  });

  it('does not schedule or persist when permission is denied', async () => {
    const repos = makeRepos();
    N.getPermissionsAsync.mockResolvedValue(perm(false, false));
    const r = await applyReminder(repos, { enabled: true, day: 3, time: '18:45' });
    expect(r).toBe('denied');
    expect(N.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(N.scheduleNotificationAsync).not.toHaveBeenCalled();
    expect(repos.setting.get('reminderEnabled')).toBeUndefined();
  });

  it('cancels when turned off', async () => {
    const repos = makeRepos();
    const r = await applyReminder(repos, { enabled: false, day: 3, time: '18:45' });
    expect(r).toBe('ok');
    expect(N.cancelScheduledNotificationAsync).toHaveBeenCalledWith(REMINDER_ID);
    expect(repos.setting.get('reminderEnabled')).toBe('false');
  });

  it('reports an error and keeps old settings when scheduling fails', async () => {
    const repos = makeRepos();
    N.getPermissionsAsync.mockResolvedValue(perm(true));
    N.scheduleNotificationAsync.mockRejectedValueOnce(new Error('boom'));
    expect(await applyReminder(repos, { enabled: true, day: 3, time: '18:45' })).toBe('error');
    expect(repos.setting.get('reminderEnabled')).toBeUndefined();
  });
});

describe('reminderFromBackup', () => {
  const current = { enabled: false, day: 6 as const, time: '16:00' };
  it('returns null when the backup holds no reminder settings (consent and lock are ignored)', () => {
    expect(
      reminderFromBackup(
        [
          { key: 'consentAcceptedAt', value: 'x' },
          { key: 'appLockEnabled', value: 'true' },
        ],
        current,
      ),
    ).toBeNull();
  });
  it('merges valid values over the current ones and ignores invalid ones', () => {
    expect(
      reminderFromBackup(
        [
          { key: 'reminderEnabled', value: 'true' },
          { key: 'reminderDay', value: '9' },
          { key: 'reminderTime', value: '08:15' },
        ],
        current,
      ),
    ).toEqual({ enabled: true, day: 6, time: '08:15' });
  });
});

describe('rescheduleReminderOnStart', () => {
  it('schedules when on and permission is granted, without prompting', async () => {
    const repos = makeRepos();
    repos.setting.set('reminderEnabled', 'true');
    repos.setting.set('reminderDay', '2');
    repos.setting.set('reminderTime', '09:00');
    N.getPermissionsAsync.mockResolvedValue(perm(true));
    await rescheduleReminderOnStart(repos);
    await rescheduleReminderOnStart(repos);
    expect(N.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(N.scheduleNotificationAsync).toHaveBeenCalledTimes(2);
    expect(N.scheduleNotificationAsync.mock.calls[0][0]).toMatchObject({ identifier: REMINDER_ID });
  });
  it('does nothing when off, when permission is missing, or on errors', async () => {
    const repos = makeRepos();
    await rescheduleReminderOnStart(repos);
    repos.setting.set('reminderEnabled', 'true');
    N.getPermissionsAsync.mockResolvedValue(perm(false));
    await rescheduleReminderOnStart(repos);
    N.getPermissionsAsync.mockRejectedValue(new Error('x'));
    await expect(rescheduleReminderOnStart(repos)).resolves.toBeUndefined();
    expect(N.scheduleNotificationAsync).not.toHaveBeenCalled();
  });
});

describe('syncReminderWithSettings', () => {
  it('schedules when on, cancels when off, reports denied', async () => {
    const repos = makeRepos();
    expect(await syncReminderWithSettings(repos)).toBe('off');
    expect(N.cancelScheduledNotificationAsync).toHaveBeenCalledWith(REMINDER_ID);
    repos.setting.set('reminderEnabled', 'true');
    N.getPermissionsAsync.mockResolvedValue(perm(true));
    expect(await syncReminderWithSettings(repos)).toBe('ok');
    expect(N.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
    N.getPermissionsAsync.mockResolvedValue(perm(false, false));
    expect(await syncReminderWithSettings(repos)).toBe('denied');
  });
});

describe('Android notification channel', () => {
  // Android 13+ only shows the permission prompt once the app has a notification channel.
  it('creates the channel before asking for permission', async () => {
    const { Platform } = jest.requireActual<typeof import('react-native')>('react-native');
    const restore = jest.replaceProperty(Platform, 'OS', 'android');
    try {
      const repos = makeRepos();
      N.getPermissionsAsync.mockResolvedValue(perm(false));
      N.requestPermissionsAsync.mockResolvedValue(perm(true));
      await applyReminder(repos, { enabled: true, day: 3, time: '18:45' });
      expect(N.setNotificationChannelAsync).toHaveBeenCalled();
      expect(N.requestPermissionsAsync).toHaveBeenCalled();
      expect(N.setNotificationChannelAsync.mock.invocationCallOrder[0]).toBeLessThan(
        N.requestPermissionsAsync.mock.invocationCallOrder[0],
      );
    } finally {
      restore.restore();
    }
  });
});
