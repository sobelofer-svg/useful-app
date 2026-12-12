import { fireEvent, screen } from '@testing-library/react-native';

import { makeRepos } from '@/test/makeRepos';
import { renderWithRepos, seed } from '@/test/render';
import { RepoProvider } from '@/db/RepoContext';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { TimelineScreen, truncateNote } from '../TimelineScreen';

jest.mock('@/lib/useRefreshOnFocus', () => ({
  useRefreshOnFocus: (load: () => void) => {
    const { useEffect: mockUseEffect } = jest.requireActual('react');
    mockUseEffect(load, [load]);
  },
}));

const handlers = () => ({
  onAddContact: jest.fn(),
  onOpenSession: jest.fn(),
  onOpenContact: jest.fn(),
});

function seedData() {
  const repos = makeRepos();
  const { child, speech } = seed(repos);
  const ot = repos.service.create({
    childId: child.id,
    name: 'OT',
    minutesRequired: 20,
    frequency: 'week',
    startDate: child.iepStartDate,
  });
  const s1 = repos.session.create({
    serviceId: speech.id,
    date: '2026-11-05',
    status: 'missed',
    minutes: 0,
  });
  const s2 = repos.session.create({
    serviceId: ot.id,
    date: '2026-12-01',
    status: 'delivered',
    minutes: 20,
  });
  const c1 = repos.contact.create({
    childId: child.id,
    date: '2026-12-03',
    type: 'call',
    person: 'Ms. Lee',
    note: 'Asked about speech schedule',
  });
  return { repos, speech, ot, s1, s2, c1 };
}

it('shows an empty state and the Add contact button', async () => {
  const repos = makeRepos();
  seed(repos);
  const h = handlers();
  await renderWithRepos(<TimelineScreen {...h} />, repos);
  expect(screen.getByText('No sessions logged yet')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('add-contact'));
  expect(h.onAddContact).toHaveBeenCalled();
});

it('groups by month newest first with neutral status wording', async () => {
  const { repos } = seedData();
  await renderWithRepos(<TimelineScreen {...handlers()} />, repos);
  expect(screen.getByText('December 2026')).toBeTruthy();
  expect(screen.getByText('November 2026')).toBeTruthy();
  expect(screen.getByText('Missed')).toBeTruthy();
  expect(screen.queryByText(/fail/i)).toBeNull();
  expect(screen.getByText('Call contact')).toBeTruthy();
});

it('opens the right editor for sessions and contacts', async () => {
  const { repos, s1, c1 } = seedData();
  const h = handlers();
  await renderWithRepos(<TimelineScreen {...h} />, repos);
  await fireEvent.press(screen.getByTestId(`row-s${s1.id}`));
  expect(h.onOpenSession).toHaveBeenCalledWith(s1.id);
  await fireEvent.press(screen.getByTestId(`row-c${c1.id}`));
  expect(h.onOpenContact).toHaveBeenCalledWith(c1.id);
});

it('honors the serviceId param and can clear the filter', async () => {
  const { repos, ot, s1, s2, c1 } = seedData();
  await renderWithRepos(<TimelineScreen {...handlers()} serviceId={ot.id} />, repos);
  expect(screen.getByTestId(`row-s${s2.id}`)).toBeTruthy();
  expect(screen.queryByTestId(`row-s${s1.id}`)).toBeNull();
  expect(screen.queryByTestId(`row-c${c1.id}`)).toBeNull();
  await fireEvent.press(screen.getByRole('radio', { name: 'All services' }));
  expect(screen.getByTestId(`row-s${s1.id}`)).toBeTruthy();
  expect(screen.getByTestId(`row-c${c1.id}`)).toBeTruthy();
});

it('filters by type and shows a no-match state with Clear filters', async () => {
  const { repos, s1, c1 } = seedData();
  const child = repos.child.list()[0];
  repos.service.create({
    childId: child.id,
    name: 'PT',
    minutesRequired: 10,
    frequency: 'week',
    startDate: child.iepStartDate,
  });
  await renderWithRepos(<TimelineScreen {...handlers()} />, repos);
  await fireEvent.press(screen.getByRole('radio', { name: 'Contacts' }));
  expect(screen.getByTestId(`row-c${c1.id}`)).toBeTruthy();
  expect(screen.queryByTestId(`row-s${s1.id}`)).toBeNull();

  await fireEvent.press(screen.getByRole('radio', { name: 'All' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'PT' }));
  expect(screen.getByText('Nothing matches these filters')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('clear-filters'));
  expect(screen.getByTestId(`row-c${c1.id}`)).toBeTruthy();
  expect(screen.getByTestId(`row-s${s1.id}`)).toBeTruthy();
});

it('disables the Contacts chip while a service is selected and resets type on a Home request', async () => {
  const { repos, ot, c1 } = seedData();
  const h = handlers();
  await renderWithRepos(<TimelineScreen {...h} />, repos);
  await fireEvent.press(screen.getByRole('radio', { name: 'Contacts' }));
  expect(screen.getByTestId(`row-c${c1.id}`)).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: ot.name }));
  // Type fell back to All, and Contacts can no longer be chosen.
  expect(screen.getByRole('radio', { name: 'All' }).props.accessibilityState.checked).toBe(true);
  expect(screen.getByRole('radio', { name: 'Contacts' }).props.accessibilityState.disabled).toBe(
    true,
  );
});

it('resets the type filter when a Home card request arrives', async () => {
  const { repos, ot, s2 } = seedData();
  const h = handlers();
  const ui = (props: { serviceId?: number; at?: string }) => (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <RepoProvider repos={repos}>
        <TimelineScreen {...h} serviceId={props.serviceId} serviceRequest={props.at} />
      </RepoProvider>
    </SafeAreaProvider>
  );
  const { rerender } = await renderWithRepos(<TimelineScreen {...h} />, repos);
  await fireEvent.press(screen.getByRole('radio', { name: 'Contacts' }));
  await rerender(ui({ serviceId: ot.id, at: '1' }));
  expect(screen.getByRole('radio', { name: 'All' }).props.accessibilityState.checked).toBe(true);
  expect(screen.getByTestId(`row-s${s2.id}`)).toBeTruthy();
});

it('ignores an unknown serviceId', async () => {
  const { repos, s1 } = seedData();
  await renderWithRepos(<TimelineScreen {...handlers()} serviceId={999} />, repos);
  expect(screen.getByTestId(`row-s${s1.id}`)).toBeTruthy();
});

it('re-applies the same service filter when the same Home card is tapped again', async () => {
  const { repos, ot, s1, s2 } = seedData();
  const h = handlers();
  const ui = (at: string) => (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <RepoProvider repos={repos}>
        <TimelineScreen {...h} serviceId={ot.id} serviceRequest={at} />
      </RepoProvider>
    </SafeAreaProvider>
  );
  const { rerender } = await renderWithRepos(
    <TimelineScreen {...h} serviceId={ot.id} serviceRequest="1" />,
    repos,
  );
  await fireEvent.press(screen.getByRole('radio', { name: 'All services' }));
  expect(screen.getByTestId(`row-s${s1.id}`)).toBeTruthy();

  // Same service, new tap: the filter comes back.
  await rerender(ui('2'));
  expect(screen.getByTestId(`row-s${s2.id}`)).toBeTruthy();
  expect(screen.queryByTestId(`row-s${s1.id}`)).toBeNull();

  // A plain re-render with the same request does not override the user's choice.
  await fireEvent.press(screen.getByRole('radio', { name: 'All services' }));
  await rerender(ui('2'));
  expect(screen.getByTestId(`row-s${s1.id}`)).toBeTruthy();
});

it('truncates spoken notes to 80 characters', () => {
  expect(truncateNote('short note')).toBe('short note');
  expect(truncateNote('a'.repeat(100))).toBe(`${'a'.repeat(80)}...`);
});
