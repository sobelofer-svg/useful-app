import { allowScreenCaptureAsync, preventScreenCaptureAsync } from 'expo-screen-capture';
import { Platform } from 'react-native';

const KEY = 'app-lock';

/**
 * Android only: while app lock is on, block screenshots and blank the app-switcher preview
 * (FLAG_SECURE). iOS hides the content with the cover in `AppLockGate` instead. Never throws.
 */
export async function setScreenPrivacy(enabled: boolean): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    if (enabled) await preventScreenCaptureAsync(KEY);
    else await allowScreenCaptureAsync(KEY);
  } catch {
    // Best effort; the in-app cover still hides content.
  }
}
