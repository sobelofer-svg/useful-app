import { Ionicons } from '@expo/vector-icons';
import { Redirect, Tabs, useRouter, type ErrorBoundaryProps } from 'expo-router';
import { Pressable, Text, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CrashScreen } from '@/components/CrashScreen';
import { useRepos } from '@/db/RepoContext';
import { useTheme } from '@/theme/useTheme';

type IconName = keyof typeof Ionicons.glyphMap;

/** Filled glyph when the tab is focused, outline otherwise. */
const icon = (filled: IconName, outline: IconName) =>
  function TabIcon({
    color,
    size,
    focused,
  }: {
    color: ColorValue;
    size: number;
    focused: boolean;
  }) {
    return <Ionicons name={focused ? filled : outline} color={color as string} size={size} />;
  };

export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  return <CrashScreen onRetry={() => void retry()} />;
}

export default function TabsLayout() {
  const repos = useRepos();
  const router = useRouter();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();

  // First-time users go through consent and child setup; everyone else sees the tabs.
  // Read on every render (SQLite is synchronous); the flow ends with router.replace('/').
  if (!repos.setting.get('consentAcceptedAt')) return <Redirect href="/welcome" />;
  if (repos.child.list().length === 0) return <Redirect href="/child-setup" />;

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: c.primary,
        tabBarInactiveTintColor: c.textSecondary,
        tabBarStyle: {
          backgroundColor: c.surface,
          borderTopColor: c.border,
          paddingTop: 6,
          paddingBottom: Math.max(insets.bottom, 8),
        },
        tabBarLabel: ({ color, children }) => (
          <Text maxFontSizeMultiplier={1.3} style={{ color, fontSize: 12, fontWeight: '600' }}>
            {children}
          </Text>
        ),
        headerStyle: { backgroundColor: c.background },
        headerTintColor: c.text,
        headerTitleStyle: { fontWeight: '800', fontSize: 28, letterSpacing: -0.4 },
        headerTitleAllowFontScaling: true,
        headerTitleAlign: 'left',
        tabBarIconStyle: { marginBottom: 2 },
        headerShadowVisible: false,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: icon('home', 'home-outline'),
          headerRight: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Settings"
              hitSlop={12}
              onPress={() => router.push('/settings')}
              style={{
                minWidth: 44,
                minHeight: 44,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="settings-outline" size={24} color={c.textSecondary} />
            </Pressable>
          ),
        }}
      />
      <Tabs.Screen
        name="timeline"
        options={{ title: 'Timeline', tabBarIcon: icon('time', 'time-outline') }}
      />
      <Tabs.Screen
        name="report"
        options={{ title: 'Report', tabBarIcon: icon('document-text', 'document-text-outline') }}
      />
    </Tabs>
  );
}
