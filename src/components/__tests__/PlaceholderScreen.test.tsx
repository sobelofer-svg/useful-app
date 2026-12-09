import { render, screen } from '@testing-library/react-native';

import { PlaceholderScreen } from '../PlaceholderScreen';

it('renders the title', async () => {
  await render(<PlaceholderScreen title="Home" />);
  expect(screen.getByText('Home (coming soon)')).toBeTruthy();
});
