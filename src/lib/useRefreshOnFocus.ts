import { useFocusEffect } from 'expo-router';

/** Re-runs `load` whenever the screen gains focus (data is read synchronously from SQLite). */
export function useRefreshOnFocus(load: () => void) {
  useFocusEffect(load);
}
