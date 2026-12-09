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
