import { useLocalSearchParams, useRouter } from 'expo-router';

import { TimelineScreen } from '@/screens/TimelineScreen';

export default function TimelineRoute() {
  const router = useRouter();
  const { serviceId } = useLocalSearchParams<{ serviceId?: string }>();
  const parsed = serviceId ? Number(serviceId) : NaN;
  return (
    <TimelineScreen
      serviceId={Number.isInteger(parsed) ? parsed : undefined}
      onAddContact={() => router.push('/contact')}
      onOpenSession={(id) =>
        router.push({ pathname: '/log-session', params: { sessionId: String(id) } })
      }
      onOpenContact={(id) =>
        router.push({ pathname: '/contact', params: { contactId: String(id) } })
      }
    />
  );
}
