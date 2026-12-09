import { useLocalSearchParams, useRouter } from 'expo-router';

import type { PaywallReason } from '@/features/entitlements';
import { PaywallScreen } from '@/screens/PaywallScreen';

const REASONS: readonly string[] = ['services', 'pdf', 'backup'];

export default function PaywallRoute() {
  const router = useRouter();
  const { reason } = useLocalSearchParams<{ reason?: string }>();
  return (
    <PaywallScreen
      reason={reason && REASONS.includes(reason) ? (reason as PaywallReason) : undefined}
      onClose={() => router.back()}
    />
  );
}
