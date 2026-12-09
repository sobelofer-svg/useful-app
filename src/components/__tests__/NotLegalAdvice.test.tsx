import { render, screen } from '@testing-library/react-native';

import ReportScreen from '@/app/(tabs)/report';

import { NotLegalAdvice } from '../NotLegalAdvice';

it('renders the notice', async () => {
  await render(<NotLegalAdvice />);
  expect(screen.getByText('Not legal advice')).toBeTruthy();
});

it('shows the notice on the Report screen', async () => {
  await render(<ReportScreen />);
  expect(screen.getByText('Not legal advice')).toBeTruthy();
});
