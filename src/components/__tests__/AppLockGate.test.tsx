import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as LA from 'expo-local-authentication';
import { AppState, Text } from 'react-native';

import { RepoProvider } from '@/db/RepoContext';
import { LOCK_GRACE_MS } from '@/features/appLock';
import { makeRepos } from '@/test/makeRepos';

import { AppLockGate } from '../AppLockGate';

jest.mock('expo-local-authentication', () => ({
  authenticateAsync: jest.fn(),
}));

type Listener = (s: string) => void;
let listener: Listener;
beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_t, l) => {
    listener = l as Listener;
    return { remove: jest.fn() } as never;
  });
});
afterEach(() => jest.restoreAllMocks());

const mount = async (enabled: boolean) => {
  const repos = makeRepos();
  if (enabled) repos.setting.set('appLockEnabled', 'true');
  await render(
    <RepoProvider repos={repos}>
      <AppLockGate>
        <Text>secret</Text>
      </AppLockGate>
    </RepoProvider>,
  );
  return repos;
};

it('does nothing when app lock is off', async () => {
  await mount(false);
  expect(screen.queryByTestId('app-lock-overlay')).toBeNull();
  await act(async () => listener('background'));
  expect(screen.queryByTestId('app-lock-overlay')).toBeNull();
});

it('locks at cold start and unlocks after authentication', async () => {
  jest.mocked(LA.authenticateAsync).mockResolvedValue({ success: true });
  await mount(true);
  expect(screen.getByTestId('app-lock-overlay')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('unlock'));
  await waitFor(() => expect(screen.queryByTestId('app-lock-overlay')).toBeNull());
});

it('stays locked and shows a message when authentication fails', async () => {
  jest.mocked(LA.authenticateAsync).mockResolvedValue({ success: false, error: 'user_cancel' });
  await mount(true);
  await fireEvent.press(screen.getByTestId('unlock'));
  await waitFor(() => expect(screen.getByText('Not unlocked. Try again.')).toBeTruthy());
});

it('covers in the background and locks only after the grace period', async () => {
  jest.mocked(LA.authenticateAsync).mockResolvedValue({ success: true });
  const now = jest.spyOn(Date, 'now');
  now.mockReturnValue(1_000);
  await mount(true);
  await fireEvent.press(screen.getByTestId('unlock'));
  await waitFor(() => expect(screen.queryByTestId('app-lock-overlay')).toBeNull());

  await act(async () => listener('inactive'));
  expect(screen.getByTestId('app-lock-overlay')).toBeTruthy(); // cover, no unlock button
  expect(screen.queryByTestId('unlock')).toBeNull();
  now.mockReturnValue(1_000 + 5_000);
  await act(async () => listener('active'));
  expect(screen.queryByTestId('app-lock-overlay')).toBeNull();

  await act(async () => listener('background'));
  now.mockReturnValue(1_000 + 5_000 + LOCK_GRACE_MS);
  await act(async () => listener('active'));
  expect(screen.getByTestId('unlock')).toBeTruthy();
});
