import { usePreventRemove } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

/**
 * Asks "Discard changes?" whenever a dirty screen would be removed (header cancel, Android back,
 * iOS swipe-down), so every path shows one prompt. Returns `allowClose`: call it right before
 * closing after a save or delete so the prompt is skipped.
 */
export function useDiscardGuard(dirty: boolean): () => void {
  const [discarded, setDiscarded] = useState(false);
  const allowClose = usePreventRemove(dirty && !discarded, ({ repeat }) => {
    Alert.alert('Discard changes?', undefined, [
      { text: 'Keep editing', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          setDiscarded(true);
          repeat();
        },
      },
    ]);
  });
  return allowClose;
}
