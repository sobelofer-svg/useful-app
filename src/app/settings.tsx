import { useRouter } from 'expo-router';

import { SettingsScreen } from '@/screens/SettingsScreen';

export default function SettingsRoute() {
  const router = useRouter();
  return (
    <SettingsScreen
      onEditChild={() => router.push({ pathname: '/child-setup', params: { from: 'settings' } })}
      onEditServices={() => router.push({ pathname: '/services', params: { from: 'settings' } })}
    />
  );
}
