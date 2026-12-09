import { useRouter } from 'expo-router';

import { ServicesScreen } from '@/screens/ServicesScreen';

export default function ServicesRoute() {
  const router = useRouter();
  return (
    <ServicesScreen
      onAdd={() => router.push('/service-edit')}
      onEdit={(id) => router.push({ pathname: '/service-edit', params: { id: String(id) } })}
      onDone={() => router.replace('/')}
    />
  );
}
