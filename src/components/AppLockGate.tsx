import { Ionicons } from '@expo/vector-icons';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  AccessibilityInfo,
  Platform,
  AppState,
  StyleSheet,
  Text,
  View,
  type AppStateStatus,
} from 'react-native';

import { Button } from '@/components/ui/Button';
import { useRepos } from '@/db/RepoContext';
import {
  authenticate,
  type AuthOutcome,
  disableAppLock,
  isAppLockEnabled,
  shouldLockOnReturn,
  syncScreenPrivacy,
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
  const [locked, setLocked] = useState(() => isAppLockEnabled(repos));
  const [covered, setCovered] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const leftAt = useRef<number | null>(null);
  // On iOS the Face ID / passcode sheet makes the app 'inactive'. A slow passcode entry must not
  // count as time away, or the app would lock again right after a successful unlock.
  const authenticating = useRef(false);

  useEffect(() => {
    void syncScreenPrivacy(repos);
  }, [repos]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next: AppStateStatus) => {
      if (authenticating.current) return;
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
    authenticating.current = true;
    let outcome: AuthOutcome;
    try {
      outcome = await authenticate('Unlock Minutelle');
    } finally {
      authenticating.current = false;
      leftAt.current = null;
    }
    setBusy(false);
    setCovered(false);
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

  useEffect(() => {
    if (message && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(message);
  }, [message]);

  const hidden = locked || covered;
  const lock = useMemo<LockState>(
    () => ({ hidden, locked, busy, message, unlock }),
    [hidden, locked, busy, message, unlock],
  );
  return (
    <AppLockContext.Provider value={lock}>
      <LockLayer testID="app-lock-overlay" unlockTestID="unlock">
        {children}
      </LockLayer>
    </AppLockContext.Provider>
  );
}

type LockState = {
  hidden: boolean;
  locked: boolean;
  busy: boolean;
  message: string | null;
  unlock: () => Promise<void>;
};

const AppLockContext = createContext<LockState | null>(null);

/** Content plus, while hidden, the lock panel (or a blank cover) above it. */
function LockLayer({
  testID,
  unlockTestID,
  children,
}: {
  testID: string;
  unlockTestID: string;
  children: ReactNode;
}) {
  const lock = useContext(AppLockContext);
  const { c } = useTheme();
  const hidden = !!lock?.hidden;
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
      {lock && hidden ? (
        <View testID={testID} style={[styles.overlay, { backgroundColor: c.background }]}>
          {lock.locked ? (
            <>
              <Ionicons
                name="lock-closed-outline"
                size={48}
                color={c.primary}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              />
              <Text accessibilityRole="header" style={[styles.title, { color: c.text }]}>
                Minutelle is locked
              </Text>
              {lock.message ? (
                <Text
                  accessibilityLiveRegion="polite"
                  style={[styles.msg, { color: c.textSecondary }]}
                >
                  {lock.message}
                </Text>
              ) : null}
              <Button
                testID={unlockTestID}
                label="Unlock"
                onPress={() => void lock.unlock()}
                loading={lock.busy}
                style={styles.button}
              />
            </>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/**
 * Wrap the content of every `presentation: 'modal'` route with this. On iOS a native modal is
 * presented above the root view, so the AppLockGate overlay would sit underneath it and leave the
 * sheet's content visible and usable while the app is locked.
 */
export function ModalLockCover({ children }: { children: ReactNode }) {
  return (
    <LockLayer testID="modal-lock-overlay" unlockTestID="modal-unlock">
      {children}
    </LockLayer>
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
