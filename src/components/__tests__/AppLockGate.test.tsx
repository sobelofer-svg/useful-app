import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as LA from 'expo-local-authentication';
import { AppState, Text } from 'react-native';

import { RepoProvider } from '@/db/RepoContext';
import { LOCK_GRACE_MS } from '@/features/appLock';
import { makeRepos } from '@/test/makeRepos';

import { AppLockGate, ModalLockCover } from '../AppLockGate';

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

it('does not lock again because of the inactive state its own Face ID / passcode prompt causes', async () => {
  const now = jest.spyOn(Date, 'now');
  now.mockReturnValue(1_000);
  let finish: (v: { success: true }) => void = () => {};
  jest
    .mocked(LA.authenticateAsync)
    .mockImplementation(() => new Promise((resolve) => (finish = resolve as typeof finish)));
  await mount(true);
  await fireEvent.press(screen.getByTestId('unlock'));

  // iOS: the system prompt makes the app inactive; a slow passcode entry outlasts the grace period.
  await act(async () => listener('inactive'));
  now.mockReturnValue(1_000 + LOCK_GRACE_MS * 3);
  // The result can arrive before the 'active' event.
  await act(async () => finish({ success: true }));
  await act(async () => listener('active'));

  await waitFor(() => expect(screen.queryByTestId('app-lock-overlay')).toBeNull());
  // A later short trip away still uses a fresh grace period.
  await act(async () => listener('background'));
  now.mockReturnValue(1_000 + LOCK_GRACE_MS * 3 + 1_000);
  await act(async () => listener('active'));
  expect(screen.queryByTestId('app-lock-overlay')).toBeNull();
});

it('also covers native modal screens, which iOS draws above the root overlay', async () => {
  jest.mocked(LA.authenticateAsync).mockResolvedValue({ success: true });
  const repos = makeRepos();
  repos.setting.set('appLockEnabled', 'true');
  // In the tree under test the sheet sits inside the root gate (hidden from a11y); on iOS it does not.
  const opts = { includeHiddenElements: true };
  await render(
    <RepoProvider repos={repos}>
      <AppLockGate>
        <ModalLockCover>
          <Text>sheet note</Text>
        </ModalLockCover>
      </AppLockGate>
    </RepoProvider>,
  );
  expect(screen.getByTestId('modal-lock-overlay', opts)).toBeTruthy();
  // The sheet offers its own Unlock button (on iOS the root one is underneath the sheet).
  expect(screen.getByTestId('modal-unlock', opts)).toBeTruthy();
  await fireEvent.press(screen.getByTestId('unlock'));
  await waitFor(() => expect(screen.queryByTestId('modal-lock-overlay', opts)).toBeNull());
  expect(screen.queryByTestId('app-lock-overlay')).toBeNull();

  await act(async () => listener('inactive'));
  expect(screen.getByTestId('modal-lock-overlay', opts)).toBeTruthy();
});
