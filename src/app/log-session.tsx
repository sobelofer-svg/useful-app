import { useLocalSearchParams, useRouter } from 'expo-router';

import { ModalLockCover } from '@/components/AppLockGate';
import { LogSessionScreen } from '@/screens/LogSessionScreen';

export default function LogSessionRoute() {
  const router = useRouter();
  const { serviceId, sessionId } = useLocalSearchParams<{
    serviceId?: string;
    sessionId?: string;
  }>();
  return (
    <ModalLockCover>
      <LogSessionScreen
        serviceId={serviceId ? Number(serviceId) : undefined}
        sessionId={sessionId ? Number(sessionId) : undefined}
        onClose={() => router.back()}
      />
    </ModalLockCover>
  );
}
