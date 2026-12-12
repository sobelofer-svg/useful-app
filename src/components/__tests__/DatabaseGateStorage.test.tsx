import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { DatabaseGate } from '../DatabaseGate';

const mockMigrate = jest.fn();
const mockCheck = jest.fn();
jest.mock('@/db/migrateWithSafetyCopy', () => ({
  migrateWithSafetyCopy: () => mockMigrate(),
}));
jest.mock('@/lib/webStorage', () => ({ checkStorage: () => mockCheck() }));

beforeEach(() => {
  mockMigrate.mockReset().mockResolvedValue(undefined);
  mockCheck.mockReset();
});

it('a second tab shows the message without opening the database, and Try again opens it later', async () => {
  mockCheck.mockResolvedValue('other-tab');
  await render(
    <DatabaseGate>
      <Text>app</Text>
    </DatabaseGate>,
  );
  expect(
    screen.getByText(
      'Minutelle is open in another tab. Close the other tab, then reload this one.',
    ),
  ).toBeTruthy();
  expect(mockMigrate).not.toHaveBeenCalled();

  mockCheck.mockResolvedValue('ok');
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  });
  expect(mockMigrate).toHaveBeenCalledTimes(1);
  expect(screen.getByText('app')).toBeTruthy();
});

it('without browser storage shows the no-storage message and never migrates', async () => {
  mockCheck.mockResolvedValue('no-storage');
  await render(
    <DatabaseGate>
      <Text>app</Text>
    </DatabaseGate>,
  );
  expect(screen.getByText(/can't save data here/)).toBeTruthy();
  expect(mockMigrate).not.toHaveBeenCalled();
});
