import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import migrations from '../../drizzle/migrations';
import { CrashScreen } from '@/components/CrashScreen';
import { db } from '@/db/client';
import { useTheme } from '@/theme/useTheme';

function Migrated({ children, onRetry }: { children: ReactNode; onRetry: () => void }) {
  const { c } = useTheme();
  const { success, error } = useMigrations(db, migrations);

  if (error) {
    // Raw error text is never shown. Details are not logged either (no reporting SDKs).
    return (
      <CrashScreen
        title="Could not open your data"
        message="Your logs are still saved on this phone. Try again, or close and reopen the app."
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

/** Runs migrations; "Try again" remounts so useMigrations runs again from scratch. */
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
