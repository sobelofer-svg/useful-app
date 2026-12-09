import * as LA from 'expo-local-authentication';

import { makeRepos } from '@/test/makeRepos';

import {
  LOCK_GRACE_MS,
  authenticate,
  disableAppLock,
  enableAppLock,
  shouldLockOnReturn,
} from '../appLock';

jest.mock('expo-local-authentication', () => ({
  SecurityLevel: { NONE: 0, SECRET: 1, BIOMETRIC_WEAK: 2, BIOMETRIC_STRONG: 3 },
  getEnrolledLevelAsync: jest.fn(),
  hasHardwareAsync: jest.fn(),
  isEnrolledAsync: jest.fn(),
  authenticateAsync: jest.fn(),
}));

const L = jest.mocked(LA);
beforeEach(() => {
  jest.resetAllMocks();
});

describe('shouldLockOnReturn', () => {
  it('never locks when disabled', () => {
    expect(shouldLockOnReturn(false, 0, 10 * LOCK_GRACE_MS)).toBe(false);
  });
  it('locks only after the grace period', () => {
    expect(shouldLockOnReturn(true, 1000, 1000 + LOCK_GRACE_MS - 1)).toBe(false);
    expect(shouldLockOnReturn(true, 1000, 1000 + LOCK_GRACE_MS)).toBe(true);
  });
  it('locks when the background time is unknown', () => {
    expect(shouldLockOnReturn(true, null, 5)).toBe(true);
  });
});

describe('enableAppLock', () => {
  it('refuses when the device has no passcode or biometrics', async () => {
    const repos = makeRepos();
    L.getEnrolledLevelAsync.mockResolvedValue(LA.SecurityLevel.NONE);
    L.hasHardwareAsync.mockResolvedValue(false);
    expect(await enableAppLock(repos)).toBe('unsupported');
    expect(L.authenticateAsync).not.toHaveBeenCalled();
    expect(repos.setting.get('appLockEnabled')).toBeUndefined();
  });

  it('enables only after successful authentication', async () => {
    const repos = makeRepos();
    L.getEnrolledLevelAsync.mockResolvedValue(LA.SecurityLevel.SECRET);
    L.authenticateAsync.mockResolvedValueOnce({ success: false, error: 'user_cancel' });
    expect(await enableAppLock(repos)).toBe('cancelled');
    expect(repos.setting.get('appLockEnabled')).toBeUndefined();

    L.authenticateAsync.mockResolvedValueOnce({ success: true });
    expect(await enableAppLock(repos)).toBe('ok');
    expect(repos.setting.get('appLockEnabled')).toBe('true');
    disableAppLock(repos);
    expect(repos.setting.get('appLockEnabled')).toBe('false');
  });
});

describe('authenticate', () => {
  it('maps results', async () => {
    L.authenticateAsync.mockResolvedValueOnce({ success: false, error: 'passcode_not_set' });
    expect(await authenticate('x')).toBe('unavailable');
    L.authenticateAsync.mockRejectedValueOnce(new Error('x'));
    expect(await authenticate('x')).toBe('cancelled');
  });
});
