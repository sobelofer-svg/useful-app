import { HeaderHeightContext } from 'expo-router/react-navigation';
import { useContext, useEffect, useState, type ReactNode } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** True while the software keyboard is on screen. */
export function useKeyboardVisible(): boolean {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () =>
      setVisible(true),
    );
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () =>
      setVisible(false),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return visible;
}

/** Secondary footer action (e.g. Delete) that steps aside while the keyboard is open, to keep scroll room. */
export function HideWhenKeyboardOpen({ children }: { children: ReactNode }) {
  return useKeyboardVisible() ? null : <>{children}</>;
}

/** Scrollable form screen with an optional pinned footer (primary action) above the safe area. */
export function FormScreen({
  children,
  footer,
  raised,
  inset,
}: {
  children: ReactNode;
  footer?: ReactNode;
  raised?: boolean;
  /** Pad for the status bar when the screen has no navigation header. */
  inset?: boolean;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  // Undefined when the screen has no navigation header (e.g. the Log session sheet).
  const headerHeight = useContext(HeaderHeightContext) ?? 0;
  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: raised ? c.surfaceRaised : c.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={headerHeight}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        contentContainerStyle={[
          styles.content,
          { paddingTop: spacing.lg + (inset ? insets.top : 0) },
        ]}
      >
        {children}
      </ScrollView>
      {footer ? (
        <View
          style={[
            styles.footer,
            { borderTopColor: c.border, paddingBottom: Math.max(insets.bottom, spacing.lg) },
          ]}
        >
          {footer}
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.lg },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    gap: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
