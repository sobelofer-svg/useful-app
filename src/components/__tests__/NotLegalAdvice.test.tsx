import { render, screen } from '@testing-library/react-native';

import ReportScreen from '@/app/(tabs)/report';
import { makeRepos } from '@/test/makeRepos';
import { renderWithRepos, seed } from '@/test/render';

import { NotLegalAdvice } from '../NotLegalAdvice';

jest.mock('@/lib/useRefreshOnFocus', () => ({
  useRefreshOnFocus: (load: () => void) => {
    const { useEffect: mockUseEffect } = jest.requireActual('react');
    mockUseEffect(load, [load]);
  },
}));

it('renders the notice', async () => {
  await render(<NotLegalAdvice />);
  expect(screen.getByText('Not legal advice')).toBeTruthy();
});

it('shows the notice on the Report screen', async () => {
  const repos = makeRepos();
  seed(repos);
  await renderWithRepos(<ReportScreen />, repos);
  expect(screen.getByText('Not legal advice')).toBeTruthy();
});
