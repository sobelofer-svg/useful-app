import { StyleSheet, Text, View } from 'react-native';

import { formatMinutes } from '@/lib/dates';
import { roundMinutes } from '@/lib/minutes';
import { radii, spacing, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = { title: string; a11yName: string; logged: number; promised: number };

/** "X of Y min" row with a neutral bar. Never changes color when low; no deficit wording. */
export function ProgressRow({ title, a11yName, logged, promised }: Props) {
  const { c } = useTheme();
  // Same rounding as the text, so the bar and a11y values match the numbers shown.
  const now = roundMinutes(logged);
  const max = roundMinutes(promised);
  if (max <= 0) {
    return (
      <View style={styles.row}>
        <Text style={[styles.title, { color: c.text }]}>{title}</Text>
        <Text style={[styles.value, { color: c.textSecondary }]}>
          {now > 0
            ? `${formatMinutes(logged)} min logged. No minutes promised in this period`
            : 'No minutes promised in this period'}
        </Text>
      </View>
    );
  }
  const pct = Math.min(now / max, 1) * 100;
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`${a11yName}, ${formatMinutes(logged)} of ${formatMinutes(promised)} minutes`}
      accessibilityValue={{ min: 0, max, now: Math.min(now, max) }}
      style={styles.row}
    >
      <View style={styles.head}>
        <Text style={[styles.title, { color: c.text }]}>{title}</Text>
        <Text style={[styles.value, { color: c.text }]}>
          {formatMinutes(logged)} of {formatMinutes(promised)} min
        </Text>
      </View>
      <View style={[styles.track, { backgroundColor: c.track }]}>
        <View style={[styles.fill, { backgroundColor: c.primary, width: `${pct}%` }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.sm },
  head: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  title: { ...typography.subhead },
  value: {
    ...typography.subhead,
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
    flexShrink: 1,
  },
  track: { height: 10, borderRadius: radii.pill, overflow: 'hidden' },
  fill: { height: 10, borderRadius: radii.pill },
});
