import { Pressable, StyleSheet, Text, View } from 'react-native';

import { radii, spacing, touchTarget, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props<T extends string> = {
  label?: string;
  options: readonly { value: T; label: string; disabled?: boolean }[];
  value: T | null;
  onChange: (v: T) => void;
  /** Equal-width single row (segmented control) instead of wrapping chips. */
  segmented?: boolean;
};

export function ChoiceChips<T extends string>({
  label,
  options,
  value,
  onChange,
  segmented,
}: Props<T>) {
  const { c } = useTheme();
  return (
    <View style={styles.wrap}>
      {label ? <Text style={[styles.label, { color: c.text }]}>{label}</Text> : null}
      <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {options.map((o) => {
          const selected = o.value === value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityLabel={o.label}
              accessibilityState={{ checked: selected, disabled: o.disabled }}
              disabled={o.disabled}
              onPress={() => onChange(o.value)}
              style={[
                styles.chip,
                segmented && styles.segment,
                {
                  backgroundColor: selected ? c.primaryTint : c.surface,
                  borderColor: selected ? c.primary : c.inputBorder,
                  opacity: o.disabled ? 0.4 : 1,
                },
              ]}
            >
              <Text
                maxFontSizeMultiplier={1.6}
                style={[styles.text, { color: selected ? c.primary : c.text }]}
              >
                {selected ? '✓ ' : ''}
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  label: { ...typography.subhead },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    minHeight: touchTarget.android,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segment: { flexGrow: 1, flexBasis: 0, borderRadius: radii.md, paddingHorizontal: spacing.sm },
  text: { ...typography.callout, fontWeight: '600' },
});
