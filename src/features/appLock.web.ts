import type { Repositories } from '@/db/repositories';

/**
 * Web: there is no app lock in a browser, so the lock screen never appears and Settings hides the
 * switch. The pure helper keeps the same behavior as the phone version.
 */
export const LOCK_GRACE_MS = 30_000;

export function shouldLockOnReturn(
  enabled: boolean,
  backgroundedAt: number | null,
  now: number,
  graceMs: number = LOCK_GRACE_MS,
): boolean {
  if (!enabled) return false;
  if (backgroundedAt === null) return true;
  return now - backgroundedAt >= graceMs;
}

export const syncScreenPrivacy = async (_repos: Repositories): Promise<void> => {};

/** Always off on web, even if a backup from a phone carried the setting. */
export const isAppLockEnabled = (_repos: Repositories) => false;

export const canUseAppLock = async () => false;

export type AuthOutcome = 'success' | 'cancelled' | 'unavailable';

export const authenticate = async (_promptMessage: string): Promise<AuthOutcome> => 'success';

export const enableAppLock = async (
  _repos: Repositories,
): Promise<'ok' | 'unsupported' | 'cancelled'> => 'unsupported';

export function disableAppLock(repos: Repositories): void {
  repos.setting.set('appLockEnabled', 'false');
}
