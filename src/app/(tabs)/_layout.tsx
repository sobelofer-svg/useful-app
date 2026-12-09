import { Ionicons } from '@expo/vector-icons';
import { Redirect, Tabs, useRouter } from 'expo-router';
import { Pressable, type ColorValue } from 'react-native';

import { useRepos } from '@/db/RepoContext';
import { useTheme } from '@/theme/useTheme';

const icon = (name: keyof typeof Ionicons.glyphMap) =>
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={name} color={color as string} size={size} />;
  };

export default function TabsLayout() {
  const repos = useRepos();
  const router = useRouter();
  const { c } = useTheme();

  // First-time users go through consent and child setup; everyone else sees the tabs.
  // Read on every render (SQLite is synchronous); the flow ends with router.replace('/').
  if (!repos.setting.get('consentAcceptedAt')) return <Redirect href="/welcome" />;
  if (repos.child.list().length === 0) return <Redirect href="/child-setup" />;

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: c.primary,
        tabBarInactiveTintColor: c.textSecondary,
        tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.border },
        headerStyle: { backgroundColor: c.background },
        headerTintColor: c.text,
        headerShadowVisible: false,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: icon('home-outline'),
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
        options={{ title: 'Timeline', tabBarIcon: icon('list-outline') }}
      />
      <Tabs.Screen
        name="report"
        options={{ title: 'Report', tabBarIcon: icon('document-text-outline') }}
      />
    </Tabs>
  );
}
