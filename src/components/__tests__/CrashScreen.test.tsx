import { fireEvent, render, screen } from '@testing-library/react-native';
import { Component, type ReactNode } from 'react';
import { Text } from 'react-native';

import { ErrorBoundary as RootBoundary } from '@/app/_layout';
import { ErrorBoundary as TabsBoundary } from '@/app/(tabs)/_layout';
import { CrashScreen } from '../CrashScreen';

jest.mock('@/db/client', () => ({ db: {} }));
jest.mock('@/db/repositories', () => ({ createRepositories: () => ({}) }));
jest.mock('@/features/backupFiles', () => ({ clearOldBackups: jest.fn() }));
jest.mock('@/features/exportReport', () => ({ clearOldReports: jest.fn() }));
jest.mock('@/features/reminders', () => ({ rescheduleReminderOnStart: jest.fn() }));
jest.mock('@/features/EntitlementsProvider', () => ({ EntitlementsProvider: () => null }));
jest.mock('@/components/AppLockGate', () => ({ AppLockGate: () => null }));
jest.mock('@/components/DatabaseGate', () => ({ DatabaseGate: () => null }));

const SECRET = 'Maya IEP speech 30 min';

describe('crash fallback', () => {
  it('shows neutral text and calls retry, never the error message', async () => {
    const retry = jest.fn().mockResolvedValue(undefined);
    const error = new Error(SECRET);
    for (const Boundary of [RootBoundary, TabsBoundary]) {
      await render(<Boundary error={error} retry={retry} />);
      expect(screen.getByRole('header', { name: 'Something went wrong' })).toBeTruthy();
      expect(screen.getByText('Your logs are still saved on this phone.')).toBeTruthy();
      expect(screen.queryByText(new RegExp(SECRET))).toBeNull();
      await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
      await screen.unmount();
    }
    expect(retry).toHaveBeenCalledTimes(2);
  });

  it('replaces a throwing child via a boundary', async () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const Boom = () => {
      throw new Error(SECRET);
    };
    class Catch extends Component<{ children: ReactNode }, { failed: boolean }> {
      state = { failed: false };
      static getDerivedStateFromError() {
        return { failed: true };
      }
      render() {
        return this.state.failed ? (
          <CrashScreen onRetry={() => this.setState({ failed: false })} />
        ) : (
          this.props.children
        );
      }
    }
    await render(
      <Catch>
        <Boom />
        <Text>child</Text>
      </Catch>,
    );
    expect(screen.getByTestId('crash-screen')).toBeTruthy();
    expect(screen.queryByText(new RegExp(SECRET))).toBeNull();
    spy.mockRestore();
  });
});
