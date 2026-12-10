import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { AppState } from 'react-native';

import { exportPrepSheetPdf, exportReportPdf } from '@/features/exportReport';
import { makeRepos } from '@/test/makeRepos';
import { FREE_INFO } from '@/features/entitlements';
import { makeEntitlements, renderWithRepos, seed } from '@/test/render';

import { ReportScreen } from '../ReportScreen';

jest.mock('@/lib/useRefreshOnFocus', () => ({
  useRefreshOnFocus: (load: () => void) => {
    const { useEffect: mockUseEffect } = jest.requireActual('react');
    mockUseEffect(load, [load]);
  },
}));
jest.mock('@/features/exportReport', () => ({
  exportReportPdf: jest.fn(),
  exportPrepSheetPdf: jest.fn(),
}));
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
  jest.mocked(exportPrepSheetPdf).mockReset();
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
  expect(screen.getByText('30 min, 1 session')).toBeTruthy();
  expect(screen.getByText('10 min, 1 session')).toBeTruthy();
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

it('ignores a second tap while an export is running', async () => {
  const repos = makeRepos();
  seed(repos);
  let finish: (v: { photosOmitted: number }) => void = () => {};
  jest.mocked(exportReportPdf).mockReturnValue(new Promise((r) => (finish = r)));
  await renderWithRepos(<ReportScreen />, repos);
  const button = screen.getByTestId('export-pdf');
  // Both presses run before React re-renders, so only the ref guard can stop the second.
  await act(async () => {
    fireEvent.press(button);
    fireEvent.press(button);
  });
  expect(exportReportPdf).toHaveBeenCalledTimes(1);
  await act(async () => finish({ photosOmitted: 0 }));
});

it('resolves the range with the current date at export time', async () => {
  const repos = makeRepos();
  seed(repos);
  jest.mocked(exportReportPdf).mockResolvedValue({ photosOmitted: 0 });
  await renderWithRepos(<ReportScreen />, repos);
  jest.setSystemTime(new Date(2027, 0, 2, 8, 0, 0));
  await fireEvent.press(screen.getByTestId('export-pdf'));
  await waitFor(() => expect(exportReportPdf).toHaveBeenCalledTimes(1));
  expect(jest.mocked(exportReportPdf).mock.calls[0][0].range).toEqual({
    start: '2027-01-01',
    end: '2027-01-31',
  });
});

it('refreshes the preset range when the app becomes active', async () => {
  const repos = makeRepos();
  seed(repos);
  let listener: (s: string) => void = () => {};
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((
    _: string,
    l: (s: string) => void,
  ) => {
    listener = l;
    return { remove: jest.fn() };
  }) as never);
  await renderWithRepos(<ReportScreen />, repos);
  expect(screen.getByText('Dec 1, 2026 to Dec 31, 2026')).toBeTruthy();
  jest.setSystemTime(new Date(2027, 0, 2, 8, 0, 0));
  await act(async () => listener('active'));
  expect(screen.getByText('Jan 1, 2027 to Jan 31, 2027')).toBeTruthy();
});

it('does not crash when building the report throws', async () => {
  const repos = makeRepos();
  const { speech } = seed(repos);
  jest
    .spyOn(repos.service, 'listByChild')
    .mockReturnValue([{ ...speech, startDate: undefined }] as never);
  await renderWithRepos(<ReportScreen />, repos);
  expect(screen.getByTestId('export-pdf')).toBeDisabled();
});

it('sends free-plan users to the paywall instead of exporting', async () => {
  const repos = makeRepos();
  seed(repos);
  const onUpgrade = jest.fn();
  await renderWithRepos(<ReportScreen onUpgrade={onUpgrade} />, repos, { pro: false });
  expect(screen.getByText(/PDF export is part of the paid plan/)).toBeTruthy();
  await fireEvent.press(screen.getByTestId('export-pdf'));
  expect(onUpgrade).toHaveBeenCalledTimes(1);
  expect(exportReportPdf).not.toHaveBeenCalled();
});

it('does not show the paywall prompt while the plan status is loading', async () => {
  const repos = makeRepos();
  seed(repos);
  const onUpgrade = jest.fn();
  await renderWithRepos(<ReportScreen onUpgrade={onUpgrade} />, repos, {
    entitlements: makeEntitlements({ loaded: false, isPro: false, info: FREE_INFO }),
  });
  expect(screen.getByText('Checking your plan...')).toBeTruthy();
  expect(screen.queryByText(/part of the paid plan/)).toBeNull();
  expect(screen.getByTestId('export-pdf')).toBeDisabled();
  expect(exportReportPdf).not.toHaveBeenCalled();
  expect(onUpgrade).not.toHaveBeenCalled();
});

it('shows provider and setting on the summary card', async () => {
  const repos = makeRepos();
  const { child } = seed(repos);
  repos.service.create({
    childId: child.id,
    name: 'OT',
    minutesRequired: 30,
    frequency: 'week',
    startDate: child.iepStartDate,
    provider: 'Ms. Lee',
    setting: 'Pull-out',
  });
  await renderWithRepos(<ReportScreen />, repos);
  expect(screen.getByText('Ms. Lee, Pull-out')).toBeTruthy();
});

it('words the empty state for archived services and allows export with contacts only', async () => {
  const repos = makeRepos();
  const { child, speech } = seed(repos);
  repos.service.update(speech.id, { archived: true, endDate: '2026-10-01' });
  repos.contact.create({ childId: child.id, date: '2026-12-03', type: 'email', note: 'Hello' });
  await renderWithRepos(<ReportScreen />, repos);
  expect(screen.getByText('No services have entries in this range.')).toBeTruthy();
  expect(screen.getByTestId('export-pdf')).toBeEnabled();
});

it('exports the one-page meeting prep sheet with the same range and date', async () => {
  const repos = makeRepos();
  seed(repos);
  jest.mocked(exportPrepSheetPdf).mockResolvedValue(undefined);
  await renderWithRepos(<ReportScreen />, repos);
  await fireEvent.press(screen.getByTestId('export-prep'));
  await waitFor(() => expect(exportPrepSheetPdf).toHaveBeenCalledTimes(1));
  const [data, opts] = jest.mocked(exportPrepSheetPdf).mock.calls[0];
  expect(data.rows).toHaveLength(1);
  expect(opts).toEqual({ generatedOn: '2026-12-09' });
  expect(exportReportPdf).not.toHaveBeenCalled();
});

it('shows a neutral error when the prep sheet fails', async () => {
  const repos = makeRepos();
  seed(repos);
  jest.mocked(exportPrepSheetPdf).mockRejectedValue(new Error('boom'));
  await renderWithRepos(<ReportScreen />, repos);
  await fireEvent.press(screen.getByTestId('export-prep'));
  expect(await screen.findByText(/could not be created or shared/)).toBeTruthy();
});
