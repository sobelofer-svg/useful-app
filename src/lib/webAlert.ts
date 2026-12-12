import { Alert, Platform, type AlertButton, type AlertOptions } from 'react-native';

/** The two blocking browser dialogs the web alert uses. Injected so the logic is unit-tested. */
export type BrowserDialogs = {
  alert: (text: string) => void;
  confirm: (text: string) => boolean;
};

/**
 * react-native-web's `Alert.alert` does nothing, so on web every confirmation (Delete all data,
 * delete a session, discard changes, import a backup) would silently never happen. This maps the
 * app's alerts to the browser's own dialogs:
 * - no buttons or one button: an OK dialog, then that button's handler;
 * - a cancel button plus one action (every confirmation in this app): OK runs the action,
 *   Cancel runs the cancel handler (or `onDismiss` when it has none).
 */
export function webAlert(
  dialogs: BrowserDialogs,
  title: string,
  message?: string,
  buttons?: AlertButton[],
  options?: AlertOptions,
): void {
  const text = message ? `${title}\n\n${message}` : title;
  const list = buttons ?? [];
  if (list.length <= 1) {
    dialogs.alert(text);
    list[0]?.onPress?.();
    return;
  }
  const cancel = list.find((b) => b.style === 'cancel');
  const actions = list.filter((b) => b !== cancel);
  const action = actions[actions.length - 1];
  if (dialogs.confirm(text)) {
    action?.onPress?.();
  } else if (cancel?.onPress) {
    cancel.onPress();
  } else {
    options?.onDismiss?.();
  }
}

/** Web only: routes `Alert.alert` to the browser dialogs. Does nothing on phones. */
export function installWebAlert(os: string = Platform.OS): void {
  if (os !== 'web' || typeof window === 'undefined') return;
  const dialogs: BrowserDialogs = {
    alert: (t) => window.alert(t),
    confirm: (t) => window.confirm(t),
  };
  Alert.alert = (title, message, buttons, options) =>
    webAlert(dialogs, title ?? '', message ?? undefined, buttons, options);
}
