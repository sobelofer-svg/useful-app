import * as ScreenCapture from 'expo-screen-capture';
import { Platform } from 'react-native';

import { makeRepos } from '@/test/makeRepos';

import { disableAppLock, syncScreenPrivacy } from '../appLock';
import { setScreenPrivacy } from '../screenPrivacy';

jest.mock('expo-local-authentication', () => ({}));

const SC = jest.mocked(ScreenCapture);
const original = Platform.OS;
afterEach(() => {
  Platform.OS = original;
  jest.clearAllMocks();
});

it('blocks capture on Android while app lock is on and allows it when off', async () => {
  Platform.OS = 'android';
  await setScreenPrivacy(true);
  expect(SC.preventScreenCaptureAsync).toHaveBeenCalledTimes(1);
  await setScreenPrivacy(false);
  expect(SC.allowScreenCaptureAsync).toHaveBeenCalledTimes(1);
});

it('does nothing on iOS, and never throws', async () => {
  Platform.OS = 'ios';
  await setScreenPrivacy(true);
  expect(SC.preventScreenCaptureAsync).not.toHaveBeenCalled();
  Platform.OS = 'android';
  SC.preventScreenCaptureAsync.mockRejectedValueOnce(new Error('x'));
  await expect(setScreenPrivacy(true)).resolves.toBeUndefined();
});

it('applies the saved lock state at start and when the lock is turned off', async () => {
  Platform.OS = 'android';
  const repos = makeRepos();
  repos.setting.set('appLockEnabled', 'true');
  await syncScreenPrivacy(repos);
  expect(SC.preventScreenCaptureAsync).toHaveBeenCalledTimes(1);
  disableAppLock(repos);
  expect(SC.allowScreenCaptureAsync).toHaveBeenCalledTimes(1);
});
