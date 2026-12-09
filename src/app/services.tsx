import { useLocalSearchParams, useRouter } from 'expo-router';

import { ServicesScreen } from '@/screens/ServicesScreen';

export default function ServicesRoute() {
  const router = useRouter();
  const { from } = useLocalSearchParams<{ from?: string }>();
  // First-time setup finishes on Home. From Settings, go back: replacing with '/' there would
  // stack a second copy of the tabs on top of Settings.
  return (
    <ServicesScreen
      onAdd={() => router.push('/service-edit')}
      onEdit={(id) => router.push({ pathname: '/service-edit', params: { id: String(id) } })}
      onDone={() => (from === 'settings' ? router.back() : router.replace('/'))}
    />
  );
}
