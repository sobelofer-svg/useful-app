import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { spacing, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = {
  icon: keyof typeof Ionicons.glyphMap;
  title?: string;
  body: string;
  /** Optional action (usually a Button) shown under the text. */
  children?: ReactNode;
};

/** Centered empty state: 72px tinted circular icon badge, title, body, optional action. */
export function EmptyState({ icon, title, body, children }: Props) {
  const { c } = useTheme();
  return (
    <View style={styles.wrap}>
      <View
        style={[styles.badge, { backgroundColor: c.primaryTint }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Ionicons name={icon} size={32} color={c.primary} />
      </View>
      {title ? <Text style={[styles.title, { color: c.text }]}>{title}</Text> : null}
      <Text style={[styles.body, { color: c.textSecondary }]}>{body}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xxl,
    maxWidth: 320,
    alignSelf: 'center',
    width: '100%',
  },
  badge: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  title: { ...typography.title2, textAlign: 'center' },
  body: { ...typography.body, textAlign: 'center' },
});
