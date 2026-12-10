import { render, screen } from '@testing-library/react-native';

import { WebComingSoon } from '../WebComingSoon';

test('shows a soft web-version note with no date', async () => {
  await render(<WebComingSoon />);
  expect(screen.getByText('Web version')).toBeTruthy();
  expect(screen.getByText('Coming soon')).toBeTruthy();
  const card = screen.getByTestId('web-coming-soon');
  expect(card.props.accessibilityLabel).not.toMatch(/\d{4}|sync|cloud/i);
});
