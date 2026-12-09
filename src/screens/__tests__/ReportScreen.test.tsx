import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { exportReportPdf } from '@/features/exportReport';
import { makeRepos } from '@/test/makeRepos';
import { renderWithRepos, seed } from '@/test/render';

import { ReportScreen } from '../ReportScreen';

jest.mock('@/lib/useRefreshOnFocus', () => ({
  useRefreshOnFocus: (load: () => void) => {
    const { useEffect: mockUseEffect } = jest.requireActual('react');
    mockUseEffect(load, [load]);
  },
}));
jest.mock('@/features/exportReport', () => ({ exportReportPdf: jest.fn() }));
// The native picker cannot run in Jest: a pressable that sets a fixed date stands in for it.
jest.mock('@/components/ui/DateField', () => ({
  DateField: ({
    label,
    onChange: mockOnChange,
    error,
    testID,
  }: {
    label: string;
    onChange: (v: string) => void;
    error?: string;
    testID: string;
  }) => {
    const { Pressable: P, Text: T, View: V } = jest.requireActual('react-native');
    const next = label === 'Start date' ? '2026-12-20' : '2026-12-05';
    return (
      <V>
        <P testID={testID} onPress={() => mockOnChange(next)}>
          <T>{label}</T>
        </P>
        {error ? <T>{error}</T> : null}
      </V>
    );
  },
}));

beforeEach(() => {
  jest.useFakeTimers({
    now: new Date(2026, 11, 9, 10, 0, 0),
    doNotFake: ['nextTick', 'setImmediate'],
  });
  jest.mocked(exportReportPdf).mockReset();
});
afterEach(() => jest.useRealTimers());

it('shows per-service numbers and the legal notice', async () => {
  const repos = makeRepos();
  const { speech } = seed(repos);
  repos.session.create({
    serviceId: speech.id,
    date: '2026-12-02',
    status: 'delivered',
    minutes: 30,
  });
  repos.session.create({
    serviceId: speech.id,
    date: '2026-12-03',
    status: 'partial',
    minutes: 10,
  });
  repos.session.create({ serviceId: speech.id, date: '2026-12-04', status: 'missed', minutes: 0 });
  await renderWithRepos(<ReportScreen />, repos);

  expect(screen.getByText('Not legal advice')).toBeTruthy();
  expect(screen.getByText('Speech')).toBeTruthy();
  expect(screen.getByText('Dec 1, 2026 to Dec 31, 2026')).toBeTruthy();
  expect(screen.getByText('133 min')).toBeTruthy(); // 30 min/week * 31 days / 7
  expect(screen.getByText('30 min (1)')).toBeTruthy();
  expect(screen.getByText('10 min (1)')).toBeTruthy();
  expect(screen.queryByText(/owed|remaining|behind/i)).toBeNull();
});

it('explains an IEP that has not started and disables export', async () => {
  const repos = makeRepos();
  repos.child.create({ name: 'Sam', iepStartDate: '2027-02-01', iepEndDate: '2027-12-31' });
  await renderWithRepos(<ReportScreen />, repos);
  await fireEvent.press(screen.getByRole('radio', { name: 'IEP to date' }));
  expect(screen.getByText(/has not been reached yet/)).toBeTruthy();
  expect(screen.getByTestId('export-pdf')).toBeDisabled();
});

it('shows the empty state for no services', async () => {
  const repos = makeRepos();
  repos.child.create({ name: 'Sam', iepStartDate: '2026-09-01', iepEndDate: '2027-08-31' });
  await renderWithRepos(<ReportScreen />, repos);
  expect(screen.getByText('No services are set up yet.')).toBeTruthy();
  expect(screen.getByTestId('export-pdf')).toBeDisabled();
});

it('notes unreadable entries neutrally', async () => {
  const repos = makeRepos();
  const { speech } = seed(repos);
  // The repository refuses bad dates, so a damaged row is simulated at read time.
  const bad = { id: 1, serviceId: speech.id, date: 'garbage', status: 'delivered', minutes: 30 };
  jest.spyOn(repos.session, 'listByChild').mockReturnValue([bad] as never);
  await renderWithRepos(<ReportScreen />, repos);
  expect(screen.getByText('1 entry could not be read and was left out.')).toBeTruthy();
});

it('validates a custom range where the start is after the end', async () => {
  const repos = makeRepos();
  seed(repos);
  await renderWithRepos(<ReportScreen />, repos);
  await fireEvent.press(screen.getByRole('radio', { name: 'Custom' }));
  await fireEvent.press(screen.getByTestId('custom-start')); // start Dec 20
  await fireEvent.press(screen.getByTestId('custom-end')); // end Dec 5
  expect(screen.getByText('Start date must be on or before the end date.')).toBeTruthy();
  expect(screen.queryByText('Speech')).toBeNull();
  expect(screen.getByTestId('export-pdf')).toBeDisabled();
});

it('exports with the photo toggle and the generated-on date', async () => {
  const repos = makeRepos();
  seed(repos);
  jest.mocked(exportReportPdf).mockResolvedValue({ photosOmitted: 0 });
  await renderWithRepos(<ReportScreen />, repos);
  await fireEvent(screen.getByTestId('include-photos'), 'valueChange', true);
  await fireEvent.press(screen.getByTestId('export-pdf'));
  await waitFor(() => expect(exportReportPdf).toHaveBeenCalledTimes(1));
  const [data, opts] = jest.mocked(exportReportPdf).mock.calls[0];
  expect(data.rows).toHaveLength(1);
  expect(opts).toEqual({ includePhotos: true, generatedOn: '2026-12-09' });
});

it('dates the export with the current day even if the screen was opened the day before', async () => {
  const repos = makeRepos();
  seed(repos);
  jest.mocked(exportReportPdf).mockResolvedValue({ photosOmitted: 0 });
  await renderWithRepos(<ReportScreen />, repos);
  jest.setSystemTime(new Date(2026, 11, 10, 8, 0, 0));
  await fireEvent.press(screen.getByTestId('export-pdf'));
  await waitFor(() => expect(exportReportPdf).toHaveBeenCalledTimes(1));
  expect(jest.mocked(exportReportPdf).mock.calls[0][1].generatedOn).toBe('2026-12-10');
});

it('shows a neutral error when export fails', async () => {
  const repos = makeRepos();
  seed(repos);
  jest.mocked(exportReportPdf).mockRejectedValue(new Error('boom'));
  await renderWithRepos(<ReportScreen />, repos);
  await fireEvent.press(screen.getByTestId('export-pdf'));
  expect(await screen.findByText(/could not be created or shared/)).toBeTruthy();
});
