import { useRouter } from 'expo-router';

import { SettingsScreen } from '@/screens/SettingsScreen';

export default function SettingsRoute() {
  const router = useRouter();
  return (
    <SettingsScreen
      onEditChild={() => router.push({ pathname: '/child-setup', params: { from: 'settings' } })}
      onEditServices={() => router.push({ pathname: '/services', params: { from: 'settings' } })}
      onUpgrade={(reason) =>
        router.push({ pathname: '/paywall', params: reason ? { reason } : {} })
      }
      onDeleted={() => {
        // Clear the stack back to the root, then replace it with Welcome.
        if (router.canDismiss()) router.dismissAll();
        router.replace('/welcome');
      }}
    />
  );
}
