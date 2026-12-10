import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import { radii, spacing, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/**
 * Soft roadmap note. No date and no feature promises (store review and legal safety):
 * only that a web version is being worked on.
 */
export function WebComingSoon() {
  const { c } = useTheme();
  return (
    <View
      testID="web-coming-soon"
      accessible
      accessibilityLabel="Web version, coming soon. We are working on a version of IEP Tracker you can open in a web browser on your computer."
      style={[styles.card, { backgroundColor: c.primaryTint }]}
    >
      <View style={[styles.tile, { backgroundColor: c.primary }]}>
        <Ionicons name="laptop-outline" size={24} color={c.textOnPrimary} />
      </View>
      <View style={styles.text}>
        <View style={styles.head}>
          <Text style={[styles.title, { color: c.text }]}>Web version</Text>
          <View style={[styles.pill, { backgroundColor: c.surface }]}>
            <Text style={[styles.pillText, { color: c.primary }]}>Coming soon</Text>
          </View>
        </View>
        <Text style={[styles.body, { color: c.textSecondary }]}>
          We are working on a version of IEP Tracker you can open in a web browser on your computer.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.lg,
    alignItems: 'flex-start',
  },
  tile: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: spacing.xs },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  title: { ...typography.headline },
  pill: { paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radii.pill },
  pillText: { ...typography.caption, fontWeight: '700' },
  body: { ...typography.subhead },
});
