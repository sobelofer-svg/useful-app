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
        // `at` makes each tap a new request, so tapping the same card again re-applies the filter.
        router.push({
          pathname: '/timeline',
          params: { serviceId: String(serviceId), at: String(Date.now()) },
        })
      }
      onAddService={() => router.push('/service-edit')}
      onSetUpReminder={() => router.push('/settings')}
    />
  );
}
