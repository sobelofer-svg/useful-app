import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { DatabaseGate } from '../DatabaseGate';

const mockMigrate = jest.fn();
jest.mock('@/db/migrateWithSafetyCopy', () => ({
  migrateWithSafetyCopy: () => mockMigrate(),
}));

beforeEach(() => mockMigrate.mockReset());

it('shows a labelled spinner while migrating', async () => {
  mockMigrate.mockReturnValue(new Promise(() => {}));
  await render(
    <DatabaseGate>
      <Text>app</Text>
    </DatabaseGate>,
  );
  expect(screen.getByLabelText('Loading')).toBeTruthy();
});

it('shows neutral failure text, no raw error, and Try again re-runs migrations', async () => {
  mockMigrate.mockRejectedValue(new Error('SQLITE boom Maya'));
  await render(
    <DatabaseGate>
      <Text>app</Text>
    </DatabaseGate>,
  );
  expect(screen.queryByText(/boom|Maya/)).toBeNull();
  expect(screen.getByText('Could not open your data')).toBeTruthy();
  const calls = mockMigrate.mock.calls.length;
  mockMigrate.mockResolvedValue(undefined);
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  });
  expect(mockMigrate.mock.calls.length).toBeGreaterThan(calls);
  expect(screen.getByText('app')).toBeTruthy();
});
