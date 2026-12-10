import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import migrations from '../../drizzle/migrations';
import { db } from '@/db/client';
import { AppLockGate } from '@/components/AppLockGate';
import { RepoProvider } from '@/db/RepoContext';
import { createRepositories } from '@/db/repositories';
import { clearOldBackups } from '@/features/backupFiles';
import { EntitlementsProvider } from '@/features/EntitlementsProvider';
import { rescheduleReminderOnStart } from '@/features/reminders';
import { clearOldReports } from '@/features/exportReport';
import { useTheme } from '@/theme/useTheme';

const repos = createRepositories(db);

// Reports hold child data; remove any left in the cache by an earlier session.
clearOldReports();
clearOldBackups();

export default function RootLayout() {
  const { c } = useTheme();
  const { success, error } = useMigrations(db, migrations);

  // Keep the weekly reminder scheduled (the system can drop it); safe to repeat.
  useEffect(() => {
    if (success) void rescheduleReminderOnStart(repos);
  }, [success]);

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Could not open the local database</Text>
        <Text>{error.message}</Text>
      </View>
    );
  }
  if (!success) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }
  return (
    <SafeAreaProvider>
      <RepoProvider repos={repos}>
        <EntitlementsProvider>
          <AppLockGate>
            <Stack
              screenOptions={{
                headerShown: false,
                headerStyle: { backgroundColor: c.background },
                headerTintColor: c.primary,
                headerTitleStyle: { color: c.text, fontWeight: '700', fontSize: 20 },
                headerShadowVisible: false,
                contentStyle: { backgroundColor: c.background },
              }}
            >
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="welcome" options={{ gestureEnabled: false }} />
              <Stack.Screen
                name="child-setup"
                options={{ headerShown: true, title: 'Your child' }}
              />
              <Stack.Screen name="services" options={{ headerShown: true, title: 'Services' }} />
              <Stack.Screen name="service-edit" options={{ headerShown: true, title: 'Service' }} />
              <Stack.Screen name="settings" options={{ headerShown: true, title: 'Settings' }} />
              <Stack.Screen name="log-session" options={{ presentation: 'modal' }} />
              <Stack.Screen name="contact" options={{ presentation: 'modal' }} />
              <Stack.Screen name="paywall" options={{ presentation: 'modal' }} />
            </Stack>
          </AppLockGate>
        </EntitlementsProvider>
      </RepoProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  title: { fontSize: 18, fontWeight: '600', marginBottom: 8 },
});
