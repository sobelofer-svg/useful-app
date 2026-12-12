import { fireEvent, screen } from '@testing-library/react-native';

import { PRIVACY_POLICY_URL, TERMS_URL } from '@/config';
import { makeRepos } from '@/test/makeRepos';
import { renderWithRepos } from '@/test/render';

import { openUrl } from '@/lib/openUrl';
import { WelcomeScreen } from '../WelcomeScreen';

jest.mock('@/lib/openUrl', () => ({ openUrl: jest.fn() }));

it('keeps Continue disabled until consent is checked, then stores consentAcceptedAt', async () => {
  const repos = makeRepos();
  const onContinue = jest.fn();
  await renderWithRepos(<WelcomeScreen onContinue={onContinue} />, repos);

  expect(screen.getByText('Not legal advice')).toBeTruthy();
  expect(screen.getByText('Check the box to continue')).toBeTruthy();

  await fireEvent.press(screen.getByTestId('continue'));
  expect(onContinue).not.toHaveBeenCalled();
  expect(repos.setting.get('consentAcceptedAt')).toBeUndefined();

  await fireEvent.press(screen.getByTestId('consent-checkbox'));
  await fireEvent.press(screen.getByTestId('continue'));
  expect(onContinue).toHaveBeenCalledTimes(1);
  expect(repos.setting.get('consentAcceptedAt')).toBeTruthy();
});

it('opens the Terms of Use and Privacy Policy links', async () => {
  await renderWithRepos(<WelcomeScreen onContinue={jest.fn()} />, makeRepos());

  await fireEvent.press(screen.getByRole('link', { name: 'Terms of Use' }));
  expect(openUrl).toHaveBeenLastCalledWith(TERMS_URL);

  await fireEvent.press(screen.getByRole('link', { name: 'Privacy Policy' }));
  expect(openUrl).toHaveBeenLastCalledWith(PRIVACY_POLICY_URL);
});

it('reads the agreement as one sentence with the two links on their own rows', async () => {
  await renderWithRepos(<WelcomeScreen onContinue={jest.fn()} />, makeRepos());
  expect(
    screen.getByText('By continuing, you agree to the Terms of Use and the Privacy Policy.'),
  ).toBeTruthy();
  expect(screen.getByTestId('terms-link')).toHaveStyle({ minHeight: 44 });
  expect(screen.getByTestId('privacy-link')).toHaveStyle({ minHeight: 44 });
});
