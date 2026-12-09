import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { Alert, Linking } from 'react-native';

import { PRIVACY_POLICY_URL } from '@/config';
import { makeRepos } from '@/test/makeRepos';
import { renderWithRepos, seed } from '@/test/render';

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
jest.mock('@/features/exportReport', () => ({ clearOldReports: jest.fn() }));

const N = jest.mocked(Notifications);
const perm = (granted: boolean, canAskAgain = true) =>
  ({ granted, canAskAgain }) as Notifications.NotificationPermissionsStatus;

function setup() {
  const repos = makeRepos();
  const props = { onEditChild: jest.fn(), onEditServices: jest.fn(), onDeleted: jest.fn() };
  return { repos, props, ui: <SettingsScreen {...props} /> };
}

beforeEach(() => jest.clearAllMocks());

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
