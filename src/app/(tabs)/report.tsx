import { useRouter } from 'expo-router';

import { ReportScreen } from '@/screens/ReportScreen';

export default function ReportRoute() {
  const router = useRouter();
  return (
    <ReportScreen
      onUpgrade={() => router.push({ pathname: '/paywall', params: { reason: 'pdf' } })}
    />
  );
}
