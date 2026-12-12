import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';

import { CrashScreen } from '@/components/CrashScreen';
import { migrateWithSafetyCopy } from '@/db/migrateWithSafetyCopy';
import { platformFeatures } from '@/lib/platformFeatures';
import { useTheme } from '@/theme/useTheme';

/**
 * Web: the usual cause is the app already open in another tab (the browser database allows one
 * connection), so the message says how to get past it.
 */
export const openErrorMessage = (os: string) =>
  platformFeatures(os).isWeb
    ? 'Your logs are still saved in this browser. If this app is open in another tab or window, close it, then try again.'
    : 'Your logs are still saved on this phone. Try again, or close and reopen the app.';

function Migrated({ children, onRetry }: { children: ReactNode; onRetry: () => void }) {
  const { c } = useTheme();
  const [state, setState] = useState<{ success: boolean; error?: unknown }>({ success: false });
  const { success, error } = state;

  useEffect(() => {
    let cancelled = false;
    migrateWithSafetyCopy().then(
      () => !cancelled && setState({ success: true }),
      (e) => !cancelled && setState({ success: false, error: e ?? new Error('migration failed') }),
    );
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) {
    // Raw error text is never shown. Details are not logged either (no reporting SDKs).
    return (
      <CrashScreen
        title="Could not open your data"
        message={openErrorMessage(Platform.OS)}
        onRetry={onRetry}
      />
    );
  }
  if (!success) {
    return (
      <View style={[styles.center, { backgroundColor: c.background }]}>
        <ActivityIndicator accessibilityLabel="Loading" color={c.primary} />
      </View>
    );
  }
  return <>{children}</>;
}

/** Runs migrations; "Try again" remounts so migration runs again from scratch. */
export function DatabaseGate({ children }: { children: ReactNode }) {
  const [attempt, setAttempt] = useState(0);
  return (
    <Migrated key={attempt} onRetry={() => setAttempt((n) => n + 1)}>
      {children}
    </Migrated>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
});
