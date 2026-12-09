import { useLocalSearchParams, useRouter } from 'expo-router';

import { ModalLockCover } from '@/components/AppLockGate';
import type { PaywallReason } from '@/features/entitlements';
import { PaywallScreen } from '@/screens/PaywallScreen';

const REASONS: readonly string[] = ['services', 'pdf', 'backup'];

export default function PaywallRoute() {
  const router = useRouter();
  const { reason } = useLocalSearchParams<{ reason?: string }>();
  return (
    <ModalLockCover>
      <PaywallScreen
        reason={reason && REASONS.includes(reason) ? (reason as PaywallReason) : undefined}
        onClose={() => router.back()}
      />
    </ModalLockCover>
  );
}
