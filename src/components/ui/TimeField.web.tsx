import { createElement, useId } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { parseReminderTime } from '@/features/reminders';
import { radii, spacing, touchTarget, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { useDraftText } from './useDraftText';

type Props = {
  label: string;
  value: string; // HH:mm, 24 hour
  onChange: (time: string) => void;
  testID?: string;
};

const isValidTime = (t: string) => Boolean(parseReminderTime(t));

/** Web: the browser's own time input. Its value is already HH:mm. */
export function TimeField({ label, value, onChange, testID }: Props) {
  const { c, scheme } = useTheme();
  const id = useId();
  const [draft, onText] = useDraftText(value, isValidTime, onChange);
  return (
    <View style={styles.wrap}>
      <Text nativeID={`${id}-label`} style={[styles.label, { color: c.text }]}>
        {label}
      </Text>
      {createElement('input', {
        type: 'time',
        id,
        'data-testid': testID,
        'aria-labelledby': `${id}-label`,
        value: draft,
        onChange: (e: { target: { value: string } }) => onText(e.target.value),
        style: {
          ...inputStyle,
          backgroundColor: c.surface,
          color: c.text,
          borderColor: c.inputBorder,
          colorScheme: scheme,
        },
      })}
    </View>
  );
}

const inputStyle = {
  minHeight: Math.max(52, touchTarget.android),
  borderRadius: radii.md,
  borderWidth: 1,
  borderStyle: 'solid',
  paddingLeft: spacing.lg,
  paddingRight: spacing.lg,
  fontSize: typography.body.fontSize,
  // Same stack react-native-web uses for Text; 'inherit' picked up the page's serif default.
  fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  boxSizing: 'border-box',
} as const;

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  label: { ...typography.subhead },
});
