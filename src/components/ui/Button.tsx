import { Ionicons } from '@expo/vector-icons';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';

import { elevation, radii, spacing, touchTarget, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Variant = 'primary' | 'secondary' | 'text' | 'destructive';

type Props = {
  label: string;
  onPress: () => void;
  variant?: Variant;
  disabled?: boolean;
  loading?: boolean;
  compact?: boolean;
  /** Optional Ionicons glyph shown before the label (decorative). */
  icon?: keyof typeof Ionicons.glyphMap;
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
  icon,
  accessibilityLabel,
  testID,
  style,
}: Props) {
  const { c, scheme } = useTheme();
  const off = disabled || loading;

  const base = { bg: 'transparent', pressed: c.primaryTint, border: 'transparent', fg: c.primary };
  if (variant === 'primary') {
    Object.assign(base, { bg: c.primary, pressed: c.primaryPressed, fg: c.textOnPrimary });
  } else if (variant === 'secondary') {
    // Tinted fill, no border: calmer than an outlined button.
    Object.assign(base, { bg: c.primaryTint, pressed: c.track });
  } else if (variant === 'destructive') {
    Object.assign(base, { bg: c.surface, border: c.error, fg: c.error, pressed: c.primaryTint });
  }
  // Pressed secondary/text variants sit on a darker tint: use the darker brand color for contrast.
  const pressedFg = variant === 'secondary' || variant === 'text' ? c.primaryPressed : base.fg;
  if (disabled) {
    Object.assign(base, {
      bg: variant === 'primary' || variant === 'secondary' ? c.disabledBg : base.bg,
      border: variant === 'destructive' ? c.disabledText : 'transparent',
      fg: c.disabledText,
    });
  }

  const pill = variant === 'primary' || variant === 'secondary';
  const lift = variant === 'primary' && scheme === 'light' && !off ? elevation.button : null;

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
        { borderRadius: pill ? radii.pill : radii.md },
        {
          backgroundColor: pressed && !off ? base.pressed : base.bg,
          borderColor: base.border,
          borderWidth: variant === 'destructive' ? 1 : 0,
        },
        lift,
        style,
      ]}
    >
      {({ pressed }) => {
        const fg = pressed && !off ? pressedFg : base.fg;
        // While loading, the label stays laid out (invisible) so the button keeps its width.
        return (
          <View>
            <View style={[styles.content, loading && styles.hidden]}>
              {icon ? <Ionicons name={icon} size={compact ? 18 : 20} color={fg} /> : null}
              <Text style={[styles.label, { color: fg }]}>{label}</Text>
            </View>
            {loading ? (
              <View style={styles.spinner}>
                <ActivityIndicator accessibilityLabel="Loading" color={base.fg} />
              </View>
            ) : null}
          </View>
        );
      }}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 52,
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compact: {
    minHeight: Platform.OS === 'android' ? touchTarget.android : touchTarget.min,
    minWidth: 64,
    paddingHorizontal: spacing.lg,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  hidden: { opacity: 0 },
  spinner: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  label: { ...typography.button },
});
