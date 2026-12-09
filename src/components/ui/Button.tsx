import { ActivityIndicator, Pressable, StyleSheet, Text, type ViewStyle } from 'react-native';

import { radii, spacing, touchTarget, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Variant = 'primary' | 'secondary' | 'text' | 'destructive';

type Props = {
  label: string;
  onPress: () => void;
  variant?: Variant;
  disabled?: boolean;
  loading?: boolean;
  compact?: boolean;
  accessibilityLabel?: string;
  testID?: string;
  style?: ViewStyle;
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
  loading,
  compact,
  accessibilityLabel,
  testID,
  style,
}: Props) {
  const { c } = useTheme();
  const off = disabled || loading;

  const base = { bg: 'transparent', pressed: c.primaryTint, border: 'transparent', fg: c.primary };
  if (variant === 'primary') {
    Object.assign(base, { bg: c.primary, pressed: c.primaryPressed, fg: c.textOnPrimary });
  } else if (variant === 'secondary') {
    Object.assign(base, { bg: c.surface, border: c.primary });
  } else if (variant === 'destructive') {
    Object.assign(base, { bg: c.surface, border: c.error, fg: c.error, pressed: c.primaryTint });
  }
  if (disabled) {
    Object.assign(base, {
      bg: variant === 'primary' ? c.disabledBg : base.bg,
      border: variant === 'primary' || variant === 'text' ? 'transparent' : c.disabledText,
      fg: c.disabledText,
    });
  }

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPress={onPress}
      android_ripple={{ color: c.primaryTint }}
      style={({ pressed }) => [
        styles.base,
        compact && styles.compact,
        {
          backgroundColor: pressed && !off ? base.pressed : base.bg,
          borderColor: base.border,
          borderWidth: variant === 'secondary' || variant === 'destructive' ? 1 : 0,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={base.fg} />
      ) : (
        <Text style={[styles.label, { color: base.fg }]}>{label}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 52,
    borderRadius: radii.md,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compact: { minHeight: touchTarget.min, minWidth: 64, paddingHorizontal: spacing.lg },
  label: { ...typography.button },
});
