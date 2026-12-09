import { useLocalSearchParams, useRouter } from 'expo-router';

import { ContactScreen } from '@/screens/ContactScreen';

export default function ContactRoute() {
  const router = useRouter();
  const { contactId } = useLocalSearchParams<{ contactId?: string }>();
  return (
    <ContactScreen
      contactId={contactId ? Number(contactId) : undefined}
      onClose={() => router.back()}
    />
  );
}
