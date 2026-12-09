import { useLocalSearchParams, useRouter } from 'expo-router';

import { ContactScreen } from '@/screens/ContactScreen';

export default function ContactRoute() {
  const router = useRouter();
  const { contactId } = useLocalSearchParams<{ contactId?: string }>();
  const parsed = contactId ? Number(contactId) : NaN;
  return (
    <ContactScreen
      contactId={Number.isInteger(parsed) ? parsed : undefined}
      onClose={() => router.back()}
    />
  );
}
