import { act, fireEvent, screen } from '@testing-library/react-native';
import { AppState } from 'react-native';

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

it('keeps the Log button and progress bars reachable by screen readers', async () => {
  const repos = makeRepos();
  const { speech } = seed(repos);
  const onOpenService = jest.fn();
  await renderWithRepos(<HomeScreen {...noop} onOpenService={onOpenService} />, repos);

  // An accessible ancestor (e.g. the whole card as one button) would hide these on iOS.
  const log = screen.getByTestId(`log-${speech.id}`);
  for (let node = log.parent; node; node = node.parent) {
    expect(node.props.accessible).not.toBe(true);
  }
  for (const bar of screen.getAllByRole('progressbar')) {
    for (let node = bar.parent; node; node = node.parent) {
      expect(node.props.accessible).not.toBe(true);
    }
  }

  await fireEvent.press(screen.getByRole('button', { name: 'Speech, 30 min per week' }));
  expect(onOpenService).toHaveBeenCalledWith(speech.id);
});

it('refreshes when the app returns to the foreground', async () => {
  const repos = makeRepos();
  const { speech } = seed(repos);
  let handler: (s: string) => void = () => {};
  const remove = jest.fn();
  const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation(((
    _t: string,
    h: (s: string) => void,
  ) => {
    handler = h;
    return { remove };
  }) as never);
  await renderWithRepos(<HomeScreen {...noop} />, repos);
  expect(screen.queryByText('Last logged Oct 5, 2026')).toBeNull();

  repos.session.create({
    serviceId: speech.id,
    date: '2026-10-05',
    status: 'delivered',
    minutes: 30,
  });
  await act(async () => handler('active'));
  expect(screen.getByText('Last logged Oct 5, 2026')).toBeTruthy();
  spy.mockRestore();
});

describe('weekly reminder suggestion', () => {
  // An earlier test replaces and restores AppState.addEventListener; give it a working stub.
  beforeEach(() => {
    jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((() => ({ remove: jest.fn() })) as never);
  });
  afterEach(() => jest.restoreAllMocks());

  const logged = () => {
    const repos = makeRepos();
    const { speech } = seed(repos);
    repos.session.create({
      serviceId: speech.id,
      date: '2026-10-05',
      status: 'delivered',
      minutes: 30,
    });
    return repos;
  };

  it('is not shown before anything is logged', async () => {
    const repos = makeRepos();
    seed(repos);
    await renderWithRepos(<HomeScreen {...noop} onSetUpReminder={jest.fn()} />, repos);
    expect(screen.queryByTestId('reminder-nudge')).toBeNull();
  });

  it('opens Settings from the card once something is logged', async () => {
    const onSetUpReminder = jest.fn();
    await renderWithRepos(<HomeScreen {...noop} onSetUpReminder={onSetUpReminder} />, logged());
    await fireEvent.press(screen.getByTestId('reminder-nudge-setup'));
    expect(onSetUpReminder).toHaveBeenCalled();
  });

  it('stays hidden after it is closed', async () => {
    const repos = logged();
    await renderWithRepos(<HomeScreen {...noop} onSetUpReminder={jest.fn()} />, repos);
    await fireEvent.press(screen.getByTestId('reminder-nudge-close'));
    expect(screen.queryByTestId('reminder-nudge')).toBeNull();
    expect(repos.setting.get('reminderNudgeDismissed')).toBe('true');
  });

  it('is not shown when the reminder is already on', async () => {
    const repos = logged();
    repos.setting.set('reminderEnabled', 'true');
    await renderWithRepos(<HomeScreen {...noop} onSetUpReminder={jest.fn()} />, repos);
    expect(screen.queryByTestId('reminder-nudge')).toBeNull();
  });
});
