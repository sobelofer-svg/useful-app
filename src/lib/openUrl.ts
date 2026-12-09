import { Alert, Linking } from 'react-native';

/** Opens a web link in the system browser; tells the user neutrally if it cannot be opened. */
export function openUrl(url: string): void {
  Linking.openURL(url).catch(() =>
    Alert.alert('Could not open the link', 'Check your connection and try again.'),
  );
}
