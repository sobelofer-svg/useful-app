import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { elevation, radii, spacing, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
/** Friday: the reminder's default day, highlighted as an example. */
const EXAMPLE_DAY = 5;

/** Gentle, dismissible suggestion to turn on the weekly reminder. Shown once until closed. */
export function ReminderNudge({
  onSetUp,
  onDismiss,
}: {
  onSetUp: () => void;
  onDismiss: () => void;
}) {
  const { c, scheme } = useTheme();
  const hidden = {
    pointerEvents: 'none' as const,
    importantForAccessibility: 'no-hide-descendants' as const,
    accessibilityElementsHidden: true,
  };
  return (
    <View style={[styles.shadow, scheme === 'light' ? elevation.card : null]}>
      <View testID="reminder-nudge" style={[styles.card, { backgroundColor: c.hero }]}>
        {/* Decorative rings, matching the Home header. */}
        <View {...hidden} style={[styles.ringLg, { borderColor: c.heroTile }]} />
        <View {...hidden} style={[styles.ringSm, { backgroundColor: c.heroTile }]} />

        <View style={styles.head}>
          <View style={[styles.bell, { backgroundColor: c.heroTile }]} {...hidden}>
            <Ionicons name="notifications" size={22} color={c.onHero} />
          </View>
          <View style={styles.flex}>
            <Text style={[styles.eyebrow, { color: c.onHeroMuted }]}>TIP</Text>
            <Text style={[styles.title, { color: c.onHero }]}>A gentle weekly nudge</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close weekly reminder suggestion"
            hitSlop={12}
            onPress={onDismiss}
            testID="reminder-nudge-close"
            style={[styles.close, { backgroundColor: c.heroTile }]}
          >
            <Ionicons name="close" size={16} color={c.onHero} />
          </Pressable>
        </View>

        <Text style={[styles.body, { color: c.onHeroMuted }]}>
          One quiet reminder a week to log sessions. You pick the day and time.
        </Text>

        <View style={styles.week} {...hidden}>
          {DAYS.map((d, i) => {
            const on = i === EXAMPLE_DAY;
            return (
              <View
                key={i}
                style={[
                  styles.day,
                  on ? { backgroundColor: c.onHero } : { borderWidth: 1, borderColor: c.heroTile },
                ]}
              >
                <Text style={[styles.dayText, { color: on ? c.hero : c.onHero }]}>{d}</Text>
              </View>
            );
          })}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Set up weekly reminder"
          onPress={onSetUp}
          testID="reminder-nudge-setup"
          style={({ pressed }) => [
            styles.cta,
            { backgroundColor: c.onHero, opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <Text style={[styles.ctaText, { color: c.hero }]}>Set up reminder</Text>
          <Ionicons name="arrow-forward" size={18} color={c.hero} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  shadow: { borderRadius: radii.lg },
  card: { borderRadius: radii.lg, padding: spacing.xl, gap: spacing.md, overflow: 'hidden' },
  ringLg: {
    position: 'absolute',
    width: 200,
    height: 200,
    borderRadius: 100,
    borderWidth: 20,
    right: -90,
    bottom: -110,
  },
  ringSm: { position: 'absolute', width: 56, height: 56, borderRadius: 28, right: 64, top: -24 },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  bell: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  eyebrow: { ...typography.caption, fontWeight: '700', letterSpacing: 1.2 },
  title: { ...typography.headline, fontSize: 19 },
  close: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { ...typography.subhead },
  week: { flexDirection: 'row', gap: 6 },
  day: { flex: 1, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  dayText: { ...typography.footnote, fontWeight: '700' },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: radii.pill,
  },
  ctaText: { ...typography.headline },
});
