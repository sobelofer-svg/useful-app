import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { DatabaseGate } from '../DatabaseGate';

const mockUseMigrations = jest.fn();
jest.mock('drizzle-orm/expo-sqlite/migrator', () => ({
  useMigrations: (...a: unknown[]) => mockUseMigrations(...a),
}));
jest.mock('@/db/client', () => ({ db: {} }));
jest.mock('../../../drizzle/migrations', () => ({ __esModule: true, default: {} }));

beforeEach(() => mockUseMigrations.mockReset());

it('shows a labelled spinner while migrating', async () => {
  mockUseMigrations.mockReturnValue({ success: false, error: undefined });
  await render(
    <DatabaseGate>
      <Text>app</Text>
    </DatabaseGate>,
  );
  expect(screen.getByLabelText('Loading')).toBeTruthy();
});

it('shows neutral failure text, no raw error, and Try again re-runs migrations', async () => {
  mockUseMigrations.mockReturnValue({ success: false, error: new Error('SQLITE boom Maya') });
  await render(
    <DatabaseGate>
      <Text>app</Text>
    </DatabaseGate>,
  );
  expect(screen.queryByText(/boom|Maya/)).toBeNull();
  expect(screen.getByText('Could not open your data')).toBeTruthy();
  const calls = mockUseMigrations.mock.calls.length;
  mockUseMigrations.mockReturnValue({ success: true, error: undefined });
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  });
  expect(mockUseMigrations.mock.calls.length).toBeGreaterThan(calls);
  expect(screen.getByText('app')).toBeTruthy();
});
