import { createElement, useId } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { isValidYmd } from '@/lib/dates';
import { radii, spacing, touchTarget, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { FieldError } from './TextField';

type Props = {
  label: string;
  value: string; // YYYY-MM-DD
  onChange: (ymd: string) => void;
  error?: string;
  /** Latest selectable date, YYYY-MM-DD. */
  maximumDate?: string;
  testID?: string;
};

/** Web: the browser's own date input. Its value is already YYYY-MM-DD. */
export function DateField({ label, value, onChange, error, maximumDate, testID }: Props) {
  const { c, scheme } = useTheme();
  const id = useId();
  return (
    <View style={styles.wrap}>
      <Text nativeID={`${id}-label`} style={[styles.label, { color: c.text }]}>
        {label}
      </Text>
      {createElement('input', {
        type: 'date',
        id,
        'data-testid': testID,
        'aria-labelledby': `${id}-label`,
        'aria-invalid': error ? true : undefined,
        value: isValidYmd(value) ? value : '',
        max: maximumDate && isValidYmd(maximumDate) ? maximumDate : undefined,
        onChange: (e: { target: { value: string } }) => {
          // An empty value means the user cleared a part of the date; keep the last valid one.
          if (isValidYmd(e.target.value)) onChange(e.target.value);
        },
        style: {
          ...inputStyle,
          backgroundColor: c.surface,
          color: c.text,
          borderColor: error ? c.error : c.inputBorder,
          colorScheme: scheme,
        },
      })}
      {error ? <FieldError message={error} /> : null}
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
