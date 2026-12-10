import { StyleSheet, Text } from 'react-native';

import { spacing, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** Small uppercase label above a group of cards or rows. */
export function SectionLabel({ children }: { children: string }) {
  const { c } = useTheme();
  return (
    <Text accessibilityRole="header" style={[styles.label, { color: c.textSecondary }]}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  label: {
    ...typography.caption,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    paddingHorizontal: spacing.xs,
  },
});
