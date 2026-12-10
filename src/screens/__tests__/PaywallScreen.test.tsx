import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { PRIVACY_POLICY_URL, TERMS_URL } from '@/config';
import { FREE_INFO } from '@/features/entitlements';
import { makeRepos } from '@/test/makeRepos';
import { makeEntitlements, renderWithRepos } from '@/test/render';

import { PaywallScreen } from '../PaywallScreen';

const PLANS = [
  { id: 'm', kind: 'monthly' as const, priceString: '$7.99' },
  { id: 'y', kind: 'annual' as const, priceString: '$59.99' },
];

const freeEnt = (over = {}) =>
  makeEntitlements({
    isPro: false,
    info: FREE_INFO,
    plans: { status: 'ready', plans: PLANS },
    ...over,
  });

const show = async (ent = freeEnt(), onClose = jest.fn(), reason?: 'pdf') => {
  await renderWithRepos(<PaywallScreen reason={reason} onClose={onClose} />, makeRepos(), {
    entitlements: ent,
  });
  return { ent, onClose };
};

beforeEach(() => jest.clearAllMocks());

it('compares free and paid, with prices from the store and clear renewal text', async () => {
  const { ent } = await show(freeEnt(), jest.fn(), 'pdf');
  expect(ent.loadPlans).toHaveBeenCalled();
  expect(screen.getByText('PDF export is part of the paid plan.')).toBeTruthy();
  expect(screen.getByLabelText('Services. Free: 1. Paid: Unlimited.')).toBeTruthy();
  expect(
    screen.getByLabelText('Log sessions and school contacts. Free: Yes. Paid: Yes.'),
  ).toBeTruthy();
  expect(screen.getByLabelText('PDF export. Free: No. Paid: Yes.')).toBeTruthy();
  expect(screen.getByLabelText('Meeting prep sheet (PDF). Free: No. Paid: Yes.')).toBeTruthy();
  expect(screen.getByLabelText('Monthly, $7.99 per month')).toBeTruthy();
  expect(screen.getByLabelText('Yearly, $59.99 per year')).toBeTruthy();
  expect(
    screen.getByText(/\$7\.99 per month\. Renews automatically until you cancel\./),
  ).toBeTruthy();
  expect(screen.getByText(/renews automatically .* cancelled at least 24 hours/)).toBeTruthy();
  expect(screen.getByText(/never sent with a purchase/)).toBeTruthy();
});

it('subscribes to the selected plan and closes on success', async () => {
  const { ent, onClose } = await show();
  await fireEvent.press(screen.getByTestId('plan-annual'));
  expect(screen.getByLabelText('Subscribe, $59.99 per year')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('subscribe'));
  await waitFor(() => expect(ent.purchase).toHaveBeenCalledWith('y'));
  await waitFor(() => expect(onClose).toHaveBeenCalled());
});

it('stays open and says nothing alarming when the user cancels the store sheet', async () => {
  const { onClose } = await show(freeEnt({ purchase: jest.fn().mockResolvedValue('cancelled') }));
  await fireEvent.press(screen.getByTestId('subscribe'));
  await waitFor(() => expect(screen.getByTestId('subscribe')).toBeEnabled());
  expect(onClose).not.toHaveBeenCalled();
  expect(screen.queryByTestId('paywall-message')).toBeNull();
});

it('explains pending and failed purchases', async () => {
  const purchase = jest.fn().mockResolvedValueOnce('pending').mockResolvedValueOnce('error');
  await show(freeEnt({ purchase }));
  await fireEvent.press(screen.getByTestId('subscribe'));
  await waitFor(() =>
    expect(screen.getByTestId('paywall-message')).toHaveTextContent(/waiting for approval/),
  );
  await fireEvent.press(screen.getByTestId('subscribe'));
  await waitFor(() =>
    expect(screen.getByTestId('paywall-message')).toHaveTextContent(/could not be completed/),
  );
});

it('restores purchases and reports the result', async () => {
  const restore = jest.fn().mockResolvedValueOnce('none').mockResolvedValueOnce('restored');
  await show(freeEnt({ restore }));
  await fireEvent.press(screen.getByTestId('restore'));
  await waitFor(() =>
    expect(screen.getByTestId('paywall-message')).toHaveTextContent(/No earlier purchase/),
  );
  await fireEvent.press(screen.getByTestId('restore'));
  await waitFor(() =>
    expect(screen.getByTestId('paywall-message')).toHaveTextContent(/was restored/),
  );
});

it('shows a neutral fallback, no price and no Subscribe, when offerings are unavailable', async () => {
  await show(freeEnt({ plans: { status: 'error' } }));
  expect(screen.getByTestId('plans-unavailable')).toHaveTextContent(/Prices could not be loaded/);
  expect(screen.getByTestId('subscribe')).toBeDisabled();
  expect(screen.queryByText(/\$/)).toBeNull();
});

it('retries loading prices', async () => {
  const { ent } = await show(freeEnt({ plans: { status: 'ready', plans: [] } }));
  (ent.loadPlans as jest.Mock).mockClear();
  await fireEvent.press(screen.getByLabelText('Try again'));
  expect(ent.loadPlans).toHaveBeenCalled();
});

it('labels dev mode and disables purchasing', async () => {
  await show(freeEnt({ mode: 'dev', plans: { status: 'ready', plans: [] } }));
  expect(screen.getByTestId('plans-unavailable')).toHaveTextContent(/Development mode/);
  expect(screen.getByTestId('subscribe')).toBeDisabled();
  expect(screen.getByTestId('restore')).toBeDisabled();
});

it('opens Terms and Privacy from config, and closes', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue();
  const { onClose } = await show();
  await fireEvent.press(screen.getByTestId('terms-link'));
  expect(open).toHaveBeenCalledWith(TERMS_URL);
  await fireEvent.press(screen.getByTestId('privacy-link'));
  expect(open).toHaveBeenCalledWith(PRIVACY_POLICY_URL);
  await fireEvent.press(screen.getByTestId('close'));
  expect(onClose).toHaveBeenCalled();
});

it('shows the active plan with Manage instead of Subscribe', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue();
  await show(
    makeEntitlements({ info: { ...FREE_INFO, isPro: true, managementUrl: 'https://m.test/' } }),
  );
  expect(screen.queryByTestId('subscribe')).toBeNull();
  expect(screen.getByTestId('pro-status')).toHaveTextContent('Paid plan');
  await act(async () => fireEvent.press(screen.getByLabelText('Manage subscription')));
  expect(open).toHaveBeenCalledWith('https://m.test/');
});
