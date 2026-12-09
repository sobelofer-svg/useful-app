import * as LocalAuthentication from 'expo-local-authentication';

import type { Repositories } from '@/db/repositories';

import { setScreenPrivacy } from './screenPrivacy';

/**
 * How long the app may sit in the background before it locks again. Short enough to protect a
 * phone left unattended, long enough that switching to a photo or message app and back does not
 * ask for Face ID every time.
 */
export const LOCK_GRACE_MS = 30_000;

/** Pure: should the app lock when it returns to the foreground? */
export function shouldLockOnReturn(
  enabled: boolean,
  backgroundedAt: number | null,
  now: number,
  graceMs: number = LOCK_GRACE_MS,
): boolean {
  if (!enabled) return false;
  // Unknown time in background: lock to be safe.
  if (backgroundedAt === null) return true;
  return now - backgroundedAt >= graceMs;
}

/** Applies the saved lock state to screen privacy; call once at app start. */
export const syncScreenPrivacy = (repos: Repositories) =>
  setScreenPrivacy(repos.setting.get('appLockEnabled') === 'true');

export const isAppLockEnabled = (repos: Repositories) =>
  repos.setting.get('appLockEnabled') === 'true';

/** True if the device has biometrics enrolled or at least a passcode to fall back on. */
export async function canUseAppLock(): Promise<boolean> {
  try {
    const level = await LocalAuthentication.getEnrolledLevelAsync();
    if (level !== LocalAuthentication.SecurityLevel.NONE) return true;
    return (
      (await LocalAuthentication.hasHardwareAsync()) &&
      (await LocalAuthentication.isEnrolledAsync())
    );
  } catch {
    return false;
  }
}

export type AuthOutcome = 'success' | 'cancelled' | 'unavailable';

/** Errors meaning the device has no lock set, so there is nothing to authenticate against. */
const UNAVAILABLE_ERRORS = new Set(['not_enrolled', 'passcode_not_set', 'not_available']);

/** Prompts for Face ID / fingerprint, falling back to the device passcode. */
export async function authenticate(promptMessage: string): Promise<AuthOutcome> {
  try {
    const r = await LocalAuthentication.authenticateAsync({
      promptMessage,
      cancelLabel: 'Cancel',
      disableDeviceFallback: false,
    });
    if (r.success) return 'success';
    return UNAVAILABLE_ERRORS.has(r.error) ? 'unavailable' : 'cancelled';
  } catch {
    return 'cancelled';
  }
}

/** Turns app lock on only if the device supports it and the user authenticates. */
export async function enableAppLock(
  repos: Repositories,
): Promise<'ok' | 'unsupported' | 'cancelled'> {
  if (!(await canUseAppLock())) return 'unsupported';
  const outcome = await authenticate('Turn on app lock');
  if (outcome === 'unavailable') return 'unsupported';
  if (outcome !== 'success') return 'cancelled';
  repos.setting.set('appLockEnabled', 'true');
  void setScreenPrivacy(true);
  return 'ok';
}

export function disableAppLock(repos: Repositories): void {
  repos.setting.set('appLockEnabled', 'false');
  void setScreenPrivacy(false);
}
