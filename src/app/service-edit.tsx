import { useLocalSearchParams, useRouter } from 'expo-router';

import { ServiceEditScreen } from '@/screens/ServiceEditScreen';

export default function ServiceEditRoute() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  return (
    <ServiceEditScreen
      serviceId={id ? Number(id) : undefined}
      onClose={() => router.back()}
      onUpgrade={() => router.push({ pathname: '/paywall', params: { reason: 'services' } })}
    />
  );
}
