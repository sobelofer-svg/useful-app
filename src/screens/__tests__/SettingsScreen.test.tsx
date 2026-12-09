import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { Alert, Linking } from 'react-native';

import { PRIVACY_POLICY_URL } from '@/config';
import { BackupError } from '@/features/backup';
import * as backupFiles from '@/features/backupFiles';
import { FREE_INFO } from '@/features/entitlements';
import { makeRepos } from '@/test/makeRepos';
import { makeEntitlements, renderWithRepos, seed } from '@/test/render';

import { SettingsScreen } from '../SettingsScreen';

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
jest.mock('expo-local-authentication', () => ({
  SecurityLevel: { NONE: 0 },
  getEnrolledLevelAsync: jest.fn().mockResolvedValue(1),
  authenticateAsync: jest.fn().mockResolvedValue({ success: true }),
}));
jest.mock('@/lib/attachments', () => ({ deleteAllAttachments: jest.fn() }));
jest.mock('@/features/backupFiles', () => ({
  clearOldBackups: jest.fn(),
  exportBackup: jest.fn(),
  pickBackup: jest.fn(),
  applyBackup: jest.fn(),
}));
jest.mock('@/features/exportReport', () => ({ clearOldReports: jest.fn() }));

const N = jest.mocked(Notifications);
const perm = (granted: boolean, canAskAgain = true) =>
  ({ granted, canAskAgain }) as Notifications.NotificationPermissionsStatus;

function setup() {
  const repos = makeRepos();
  const props = {
    onEditChild: jest.fn(),
    onEditServices: jest.fn(),
    onDeleted: jest.fn(),
    onUpgrade: jest.fn(),
  };
  return { repos, props, ui: <SettingsScreen {...props} /> };
}

beforeEach(() => jest.clearAllMocks());

const B = jest.mocked(backupFiles);
const free = () => makeEntitlements({ isPro: false, info: FREE_INFO });

it('shows rows, Not legal advice, and opens the privacy link from config', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue();
  const { repos, ui, props } = setup();
  await renderWithRepos(ui, repos);
  expect(screen.getByText('Not legal advice')).toBeTruthy();
  expect(screen.getByText('Subscription')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('privacy-link'));
  expect(open).toHaveBeenCalledWith(PRIVACY_POLICY_URL);
  await fireEvent.press(screen.getByTestId('edit-child'));
  expect(props.onEditChild).toHaveBeenCalled();
});

it('turns the reminder on and persists it', async () => {
  N.getPermissionsAsync.mockResolvedValue(perm(true));
  const { repos, ui } = setup();
  await renderWithRepos(ui, repos);
  await fireEvent(screen.getByTestId('reminder-switch'), 'valueChange', true);
  await waitFor(() => expect(repos.setting.get('reminderEnabled')).toBe('true'));
  expect(N.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByLabelText('Mon'));
  await waitFor(() => expect(repos.setting.get('reminderDay')).toBe('2'));
  expect(N.scheduleNotificationAsync).toHaveBeenCalledTimes(2);
  await fireEvent(screen.getByTestId('reminder-switch'), 'valueChange', false);
  await waitFor(() => expect(repos.setting.get('reminderEnabled')).toBe('false'));
  expect(N.cancelScheduledNotificationAsync).toHaveBeenCalled();
});

it('offers Open Settings when notification permission is denied', async () => {
  N.getPermissionsAsync.mockResolvedValue(perm(false, false));
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const { repos, ui } = setup();
  await renderWithRepos(ui, repos);
  await fireEvent(screen.getByTestId('reminder-switch'), 'valueChange', true);
  await waitFor(() => expect(alert).toHaveBeenCalled());
  expect(alert.mock.calls[0][0]).toBe('Notifications are off');
  expect(repos.setting.get('reminderEnabled')).toBeUndefined();
});

it('enables app lock after authentication', async () => {
  const { repos, ui } = setup();
  await renderWithRepos(ui, repos);
  await fireEvent(screen.getByTestId('lock-switch'), 'valueChange', true);
  await waitFor(() => expect(repos.setting.get('appLockEnabled')).toBe('true'));
});

it('delete all needs two steps and the typed word, then erases and navigates', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const { repos, ui, props } = setup();
  seed(repos);
  repos.setting.set('consentAcceptedAt', 'now');
  await renderWithRepos(ui, repos);

  await fireEvent.press(screen.getByTestId('delete-all'));
  expect(repos.child.list()).toHaveLength(1);
  const buttons = alert.mock.calls[0][2]!;
  await act(async () => buttons.find((b) => b.text === 'Continue')!.onPress!());

  const confirm = screen.getByTestId('delete-confirm');
  await fireEvent.press(confirm);
  expect(repos.child.list()).toHaveLength(1);

  await fireEvent.changeText(screen.getByTestId('delete-confirm-input'), 'delete');
  await fireEvent.press(confirm);
  expect(repos.child.list()).toHaveLength(1);

  await fireEvent.changeText(screen.getByTestId('delete-confirm-input'), 'DELETE');
  await fireEvent.press(confirm);
  await waitFor(() => expect(props.onDeleted).toHaveBeenCalled());
  expect(repos.child.list()).toEqual([]);
  expect(repos.setting.getAll()).toEqual({});
  expect(N.cancelAllScheduledNotificationsAsync).toHaveBeenCalled();
});

describe('backup', () => {
  const pressButton = async (alert: jest.SpyInstance, title: string, text: string) => {
    const call = alert.mock.calls.find((c) => c[0] === title)!;
    await act(async () => call[2].find((b: { text: string }) => b.text === text).onPress());
  };
  const parsed = {
    data: {
      schemaVersion: 1,
      exportedAt: '2026-12-09T00:00:00.000Z',
      appVersion: '1.0.0',
      children: [{}],
      services: [{}, {}, {}, {}],
      sessions: [],
      contacts: [],
      settings: [],
    },
    files: new Map(),
  };

  it('sends free-plan users to the paywall instead of exporting', async () => {
    const { repos, ui, props } = setup();
    await renderWithRepos(ui, repos, { entitlements: free() });
    await fireEvent.press(screen.getByTestId('export-backup'));
    expect(props.onUpgrade).toHaveBeenCalledWith('backup');
    expect(B.exportBackup).not.toHaveBeenCalled();
  });

  it('exports for the paid plan and notes files that were left out', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    B.exportBackup.mockResolvedValue({ summary: {} as never, missingFiles: 2 });
    const { repos, ui } = setup();
    await renderWithRepos(ui, repos);
    await fireEvent.press(screen.getByTestId('export-backup'));
    await waitFor(() => expect(alert).toHaveBeenCalled());
    expect(B.exportBackup).toHaveBeenCalledWith(
      repos,
      expect.objectContaining({ appVersion: '1.0.0' }),
    );
    expect(alert.mock.calls[0][0]).toBe('Backup created');
    expect(alert.mock.calls[0][1]).toContain('2 photos or attachments');
  });

  it('shows a neutral error when export fails', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    B.exportBackup.mockRejectedValue(new Error('x'));
    const { repos, ui } = setup();
    await renderWithRepos(ui, repos);
    await fireEvent.press(screen.getByTestId('export-backup'));
    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith('Could not create the backup', 'Please try again.'),
    );
  });

  it('import is never gated; shows a summary and replaces only after confirmation', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    B.pickBackup.mockResolvedValue({ status: 'ok', parsed: parsed as never });
    B.applyBackup.mockReturnValue({
      children: 1,
      services: 4,
      sessions: 0,
      contacts: 0,
      photos: 0,
    });
    const { repos, ui } = setup();
    await renderWithRepos(ui, repos, { entitlements: free() });
    await fireEvent.press(screen.getByTestId('import-backup'));
    await waitFor(() => expect(alert).toHaveBeenCalled());
    expect(alert.mock.calls[0][0]).toBe('Replace all data with this backup?');
    expect(alert.mock.calls[0][1]).toContain(
      '1 child, 4 services, 0 sessions, 0 contacts, 0 photos',
    );
    expect(B.applyBackup).not.toHaveBeenCalled();
    await pressButton(alert, 'Replace all data with this backup?', 'Replace all data');
    await waitFor(() => expect(B.applyBackup).toHaveBeenCalledWith(repos, parsed));
    await waitFor(() =>
      expect(alert.mock.calls.some((c) => c[0] === 'Backup imported')).toBe(true),
    );
  });

  it('changes nothing when the user cancels the confirmation', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    B.pickBackup.mockResolvedValue({ status: 'ok', parsed: parsed as never });
    const { repos, ui } = setup();
    await renderWithRepos(ui, repos);
    await fireEvent.press(screen.getByTestId('import-backup'));
    await waitFor(() => expect(alert).toHaveBeenCalled());
    await pressButton(alert, 'Replace all data with this backup?', 'Cancel');
    expect(B.applyBackup).not.toHaveBeenCalled();
  });

  it('does nothing when the picker is cancelled', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    B.pickBackup.mockResolvedValue({ status: 'canceled' });
    const { repos, ui } = setup();
    await renderWithRepos(ui, repos);
    await fireEvent.press(screen.getByTestId('import-backup'));
    await waitFor(() => expect(B.pickBackup).toHaveBeenCalled());
    expect(alert).not.toHaveBeenCalled();
  });

  it('explains an invalid file and says nothing was changed', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    B.pickBackup.mockRejectedValue(new BackupError('This file is not an IEP Tracker backup.'));
    const { repos, ui } = setup();
    await renderWithRepos(ui, repos);
    await fireEvent.press(screen.getByTestId('import-backup'));
    await waitFor(() => expect(alert).toHaveBeenCalled());
    expect(alert.mock.calls[0][0]).toBe('Could not import the backup');
    expect(alert.mock.calls[0][1]).toBe(
      'This file is not an IEP Tracker backup. Nothing on this phone was changed.',
    );
  });

  it('reports a failed replace without claiming success', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    B.pickBackup.mockResolvedValue({ status: 'ok', parsed: parsed as never });
    B.applyBackup.mockImplementation(() => {
      throw new Error('db');
    });
    const { repos, ui } = setup();
    await renderWithRepos(ui, repos);
    await fireEvent.press(screen.getByTestId('import-backup'));
    await waitFor(() => expect(alert).toHaveBeenCalled());
    await pressButton(alert, 'Replace all data with this backup?', 'Replace all data');
    await waitFor(() =>
      expect(alert.mock.calls.some((c) => c[0] === 'Could not import the backup')).toBe(true),
    );
    expect(alert.mock.calls.some((c) => c[0] === 'Backup imported')).toBe(false);
  });
});

describe('subscription', () => {
  it('shows the free plan with a way to the paywall', async () => {
    const { repos, ui, props } = setup();
    await renderWithRepos(ui, repos, { entitlements: free() });
    expect(screen.getByText('Free plan')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('see-paid-plan'));
    expect(props.onUpgrade).toHaveBeenCalledWith();
    expect(screen.queryByTestId('manage-subscription')).toBeNull();
  });

  it('shows the paid plan and opens the management URL', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue();
    const { repos, ui } = setup();
    await renderWithRepos(ui, repos, {
      entitlements: makeEntitlements({
        info: { ...FREE_INFO, isPro: true, managementUrl: 'https://manage.test/x' },
      }),
    });
    expect(screen.getByText('Paid plan')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('manage-subscription'));
    expect(open).toHaveBeenCalledWith('https://manage.test/x');
  });

  it('restores purchases and says what happened', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const restore = jest.fn().mockResolvedValue('none');
    const { repos, ui } = setup();
    await renderWithRepos(ui, repos, { entitlements: free2(restore) });
    await fireEvent.press(screen.getByTestId('restore-purchases'));
    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith('Nothing to restore', expect.any(String)),
    );
    expect(restore).toHaveBeenCalled();
  });

  it('labels dev mode and offers the dev toggle', async () => {
    const setDevPro = jest.fn();
    const { repos, ui } = setup();
    await renderWithRepos(ui, repos, {
      entitlements: makeEntitlements({ mode: 'dev', isPro: false, info: FREE_INFO, setDevPro }),
    });
    expect(screen.getByTestId('purchases-unavailable').props.children).toMatch(/Development mode/);
    await fireEvent(screen.getByTestId('dev-pro-switch'), 'valueChange', true);
    expect(setDevPro).toHaveBeenCalledWith(true);
    expect(screen.getByTestId('restore-purchases')).toBeDisabled();
  });
});

function free2(restore: jest.Mock) {
  return makeEntitlements({ isPro: false, info: FREE_INFO, restore });
}
