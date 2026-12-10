import { render, screen } from '@testing-library/react-native';

import { ProgressRow } from '../ui/ProgressBar';

// A period with nothing promised (IEP ended, service not started yet) can still have sessions
// logged in it. Those minutes are a fact and must not be hidden.
it('still shows logged minutes when nothing is promised in the period', async () => {
  await render(
    <ProgressRow title="This month" a11yName="Speech this month" logged={60} promised={0} />,
  );
  expect(screen.getByText(/60 min logged/)).toBeTruthy();
  expect(screen.getByText(/No minutes promised in this period/)).toBeTruthy();
});

it('keeps the plain message when nothing is promised or logged', async () => {
  await render(
    <ProgressRow title="This month" a11yName="Speech this month" logged={0} promised={0} />,
  );
  expect(screen.getByText('No minutes promised in this period')).toBeTruthy();
});
