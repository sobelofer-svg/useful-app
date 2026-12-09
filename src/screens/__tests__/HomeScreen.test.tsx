import { fireEvent, screen } from '@testing-library/react-native';

import { makeRepos } from '@/test/makeRepos';
import { renderWithRepos, seed } from '@/test/render';

import { HomeScreen } from '../HomeScreen';

jest.mock('@/lib/useRefreshOnFocus', () => ({
  useRefreshOnFocus: (load: () => void) => {
    // Runs like a focus effect: once on mount.
    const { useEffect: mockUseEffect } = jest.requireActual('react');
    mockUseEffect(load, [load]);
  },
}));

const noop = { onLog: jest.fn(), onOpenService: jest.fn(), onAddService: jest.fn() };

it('shows the empty state when there are no services', async () => {
  const repos = makeRepos();
  repos.child.create({ name: 'Sam', iepStartDate: '2026-09-01', iepEndDate: '2027-08-31' });
  await renderWithRepos(<HomeScreen {...noop} />, repos);
  expect(screen.getByText('Add your first service')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('empty-add'));
  expect(noop.onAddService).toHaveBeenCalled();
});

it('renders a service card with progress, last logged date and a Log button', async () => {
  const repos = makeRepos();
  const { speech } = seed(repos);
  repos.session.create({
    serviceId: speech.id,
    date: '2026-10-05',
    status: 'delivered',
    minutes: 30,
  });
  const onLog = jest.fn();
  await renderWithRepos(<HomeScreen {...noop} onLog={onLog} />, repos);

  expect(screen.getByText('Sam')).toBeTruthy();
  expect(screen.getByText('Speech')).toBeTruthy();
  expect(screen.getByText('Last logged Oct 5, 2026')).toBeTruthy();
  expect(screen.getAllByText(/^[\d,]+ of [\d,]+ min$/)).toHaveLength(2);
  await fireEvent.press(screen.getByTestId(`log-${speech.id}`));
  expect(onLog).toHaveBeenCalledWith(speech.id);
});

it('handles an IEP that has not started yet (no IEP-to-date range)', async () => {
  const repos = makeRepos();
  const child = repos.child.create({
    name: 'Alex',
    iepStartDate: '2999-01-01',
    iepEndDate: '2999-12-31',
  });
  repos.service.create({
    childId: child.id,
    name: 'OT',
    minutesRequired: 20,
    frequency: 'week',
    startDate: child.iepStartDate,
  });
  await renderWithRepos(<HomeScreen {...noop} />, repos);
  expect(screen.getByText('IEP starts Jan 1, 2999')).toBeTruthy();
});
