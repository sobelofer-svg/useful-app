import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, StyleSheet, Text, View, type AppStateStatus } from 'react-native';

import { Button } from '@/components/ui/Button';
import { useRepos } from '@/db/RepoContext';
import {
  authenticate,
  disableAppLock,
  isAppLockEnabled,
  shouldLockOnReturn,
} from '@/features/appLock';
import { spacing, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/**
 * Hides the app behind a lock screen when app lock is on: at cold start, and when the app returns
 * from the background after LOCK_GRACE_MS. While the app is inactive/backgrounded (which is when
 * the app switcher takes its snapshot) a cover hides the content too, even inside the grace period.
 * The children stay mounted so navigation state is kept, but are hidden from touch and screen readers.
 */
export function AppLockGate({ children }: { children: ReactNode }) {
  const repos = useRepos();
  const { c } = useTheme();
  const [locked, setLocked] = useState(() => isAppLockEnabled(repos));
  const [covered, setCovered] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const leftAt = useRef<number | null>(null);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next: AppStateStatus) => {
      if (next === 'active') {
        const left = leftAt.current;
        leftAt.current = null;
        setCovered(false);
        if (left !== null && shouldLockOnReturn(isAppLockEnabled(repos), left, Date.now())) {
          setLocked(true);
        }
      } else if (isAppLockEnabled(repos)) {
        if (leftAt.current === null) leftAt.current = Date.now();
        setCovered(true);
      }
    });
    return () => sub.remove();
  }, [repos]);

  const unlock = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    const outcome = await authenticate('Unlock IEP Tracker');
    setBusy(false);
    if (outcome === 'success') {
      setLocked(false);
    } else if (outcome === 'unavailable') {
      // The device passcode was removed, so there is nothing to check against. Do not lock the
      // parent out of their own records: turn the lock off; they can turn it on again in Settings.
      disableAppLock(repos);
      setLocked(false);
    } else {
      setMessage('Not unlocked. Try again.');
    }
  }, [busy, repos]);

  const hidden = locked || covered;
  return (
    <View style={styles.flex}>
      <View
        style={styles.flex}
        pointerEvents={hidden ? 'none' : 'auto'}
        accessibilityElementsHidden={hidden}
        importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
      >
        {children}
      </View>
      {hidden ? (
        <View testID="app-lock-overlay" style={[styles.overlay, { backgroundColor: c.background }]}>
          {locked ? (
            <>
              <Ionicons name="lock-closed-outline" size={48} color={c.primary} />
              <Text style={[styles.title, { color: c.text }]}>IEP Tracker is locked</Text>
              {message ? (
                <Text
                  accessibilityLiveRegion="polite"
                  style={[styles.msg, { color: c.textSecondary }]}
                >
                  {message}
                </Text>
              ) : null}
              <Button
                testID="unlock"
                label="Unlock"
                onPress={() => void unlock()}
                loading={busy}
                style={styles.button}
              />
            </>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    padding: spacing.xl,
  },
  title: { ...typography.title2 },
  msg: { ...typography.body },
  button: { alignSelf: 'stretch' },
});
