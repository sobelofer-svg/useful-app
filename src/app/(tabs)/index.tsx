import { useRouter } from 'expo-router';

import { HomeScreen } from '@/screens/HomeScreen';

export default function HomeRoute() {
  const router = useRouter();
  return (
    <HomeScreen
      onLog={(serviceId) =>
        router.push({ pathname: '/log-session', params: { serviceId: String(serviceId) } })
      }
      onOpenService={(serviceId) =>
        router.push({ pathname: '/timeline', params: { serviceId: String(serviceId) } })
      }
      onAddService={() => router.push('/service-edit')}
    />
  );
}
