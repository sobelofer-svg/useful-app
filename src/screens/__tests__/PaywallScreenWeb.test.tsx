import { screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { FREE_INFO } from '@/features/entitlements';
import { makeRepos } from '@/test/makeRepos';
import { makeEntitlements, renderWithRepos } from '@/test/render';

/** The paywall reads Platform.OS once at load, so load it with OS set to web. */
const loadWebPaywall = () => {
  const original = Platform.OS;
  Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
  try {
    return jest.requireActual<typeof import('../PaywallScreen')>('../PaywallScreen').PaywallScreen;
  } finally {
    Object.defineProperty(Platform, 'OS', { value: original, configurable: true });
  }
};

const show = async (isPro: boolean) => {
  const PaywallScreen = loadWebPaywall();
  await renderWithRepos(<PaywallScreen onClose={jest.fn()} />, makeRepos(), {
    entitlements: makeEntitlements({
      mode: 'web',
      isPro,
      info: { ...FREE_INFO, isPro },
      plans: { status: 'ready', plans: [] },
    }),
  });
};

it('web preview (all unlocked): no Free/Paid table, no purchase or store text', async () => {
  await show(true);
  expect(screen.getByTestId('web-plans-note')).toBeTruthy();
  expect(screen.getByText(/Every feature is available in this web preview/)).toBeTruthy();
  expect(screen.queryByLabelText(/Free: .* Paid: /)).toBeNull();
  expect(screen.queryByTestId('subscribe')).toBeNull();
  expect(screen.queryByTestId('restore')).toBeNull();
  expect(screen.queryByText(/RevenueCat/)).toBeNull();
  expect(screen.getByText(/Not legal advice/)).toBeTruthy();
});

it('web on the free plan still shows what the paid plan adds, but nothing to buy', async () => {
  await show(false);
  expect(screen.getByLabelText('PDF export. Free: No. Paid: Yes.')).toBeTruthy();
  expect(screen.getByText('Plans are available in the phone app.')).toBeTruthy();
  expect(screen.queryByTestId('subscribe')).toBeNull();
  expect(screen.queryByTestId('restore')).toBeNull();
});
