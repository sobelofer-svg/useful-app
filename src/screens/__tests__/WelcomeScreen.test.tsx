import { fireEvent, screen } from '@testing-library/react-native';

import { makeRepos } from '@/test/makeRepos';
import { renderWithRepos } from '@/test/render';

import { WelcomeScreen } from '../WelcomeScreen';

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
