import { useLocalSearchParams, useRouter } from 'expo-router';

import { ChildSetupScreen } from '@/screens/ChildSetupScreen';

export default function ChildSetupRoute() {
  const router = useRouter();
  const { from } = useLocalSearchParams<{ from?: string }>();
  // First-time setup continues to Services; editing from Settings just goes back.
  return (
    <ChildSetupScreen
      onDone={() => (from === 'settings' ? router.back() : router.replace('/services'))}
    />
  );
}
