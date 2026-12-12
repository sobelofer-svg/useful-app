import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { DatabaseGate, openErrorMessage } from '../DatabaseGate';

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
  expect(
    screen.getByText(
      'Your logs are still saved on this phone. Try again, or close and reopen the app.',
    ),
  ).toBeTruthy();
  const calls = mockMigrate.mock.calls.length;
  mockMigrate.mockResolvedValue(undefined);
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  });
  expect(mockMigrate.mock.calls.length).toBeGreaterThan(calls);
  expect(screen.getByText('app')).toBeTruthy();
});

it('on web, says where the data is and how to get past a second open tab', () => {
  expect(openErrorMessage('web')).toMatch(/in this browser/);
  expect(openErrorMessage('web')).toMatch(/another tab/);
  expect(openErrorMessage('web')).not.toMatch(/phone/);
  expect(openErrorMessage('ios')).toMatch(/on this phone/);
});
