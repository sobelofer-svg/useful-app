import { Stack, type ErrorBoundaryProps } from 'expo-router';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { db } from '@/db/client';
import { CrashScreen } from '@/components/CrashScreen';
import { DatabaseGate } from '@/components/DatabaseGate';
import { AppLockGate } from '@/components/AppLockGate';
import { RepoProvider } from '@/db/RepoContext';
import { createRepositories } from '@/db/repositories';
import { clearOldBackups } from '@/features/backupFiles';
import { EntitlementsProvider } from '@/features/EntitlementsProvider';
import { rescheduleReminderOnStart } from '@/features/reminders';
import { clearOldReports } from '@/features/exportReport';
import { installWebAlert } from '@/lib/webAlert';
import { useTheme } from '@/theme/useTheme';

// Web: confirmations use the browser's dialogs (react-native-web's Alert does nothing).
installWebAlert();

const repos = createRepositories(db);

// Reports hold child data; remove any left in the cache by an earlier session.
clearOldReports();
clearOldBackups();

export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  return <CrashScreen onRetry={() => void retry()} />;
}

export default function RootLayout() {
  return (
    <DatabaseGate>
      <RootStack />
    </DatabaseGate>
  );
}

function RootStack() {
  const { c } = useTheme();

  // Keep the weekly reminder scheduled (the system can drop it); safe to repeat.
  useEffect(() => {
    void rescheduleReminderOnStart(repos);
  }, []);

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
