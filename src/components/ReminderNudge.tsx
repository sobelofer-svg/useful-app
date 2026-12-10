import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { radii, spacing, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** Gentle, dismissible suggestion to turn on the weekly reminder. Shown once until closed. */
export function ReminderNudge({
  onSetUp,
  onDismiss,
}: {
  onSetUp: () => void;
  onDismiss: () => void;
}) {
  const { c } = useTheme();
  return (
    <View testID="reminder-nudge" style={[styles.card, { backgroundColor: c.primaryTint }]}>
      <View style={[styles.tile, { backgroundColor: c.primary }]}>
        <Ionicons name="notifications-outline" size={24} color={c.textOnPrimary} />
      </View>
      <View style={styles.text}>
        <View style={styles.head}>
          <Text style={[styles.title, { color: c.text }]}>Weekly reminder</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close weekly reminder suggestion"
            hitSlop={12}
            onPress={onDismiss}
            testID="reminder-nudge-close"
          >
            <Ionicons name="close" size={20} color={c.textSecondary} />
          </Pressable>
        </View>
        <Text style={[styles.body, { color: c.textSecondary }]}>
          Get one quiet reminder a week to log sessions. You pick the day and time.
        </Text>
        <Button
          label="Set up reminder"
          variant="secondary"
          compact
          onPress={onSetUp}
          style={styles.button}
          testID="reminder-nudge-setup"
        />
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
  tile: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: spacing.sm },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { ...typography.headline },
  body: { ...typography.subhead },
  button: { alignSelf: 'flex-start' },
});
