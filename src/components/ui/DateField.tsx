import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { formatYmd, fromYmd, isValidYmd, toYmd } from '@/lib/dates';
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

/** Native date picker: dialog on Android, inline calendar on iOS. Works in Expo Go. */
export function DateField({ label, value, onChange, error, maximumDate, testID }: Props) {
  const { c, scheme } = useTheme();
  const [open, setOpen] = useState(false);
  const date = isValidYmd(value) ? fromYmd(value) : new Date();
  const max = maximumDate && isValidYmd(maximumDate) ? fromYmd(maximumDate) : undefined;

  const press = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: date,
        mode: 'date',
        maximumDate: max,
        onValueChange: (_e, d) => onChange(toYmd(d)),
      });
    } else {
      setOpen((o) => !o);
    }
  };

  return (
    <View style={styles.wrap}>
      <Text style={[styles.label, { color: c.text }]}>{label}</Text>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${formatYmd(value)}`}
        accessibilityHint="Opens a date picker"
        accessibilityState={{ expanded: open }}
        onPress={press}
        style={[
          styles.field,
          { backgroundColor: c.surface, borderColor: error ? c.error : c.inputBorder },
        ]}
      >
        <Text style={[styles.value, { color: c.text }]}>{formatYmd(value)}</Text>
      </Pressable>
      {open && Platform.OS !== 'android' ? (
        <DateTimePicker
          value={date}
          mode="date"
          display="inline"
          maximumDate={max}
          themeVariant={scheme}
          accentColor={c.primary}
          onValueChange={(_e, d) => {
            onChange(toYmd(d));
            setOpen(false);
          }}
        />
      ) : null}
      {error ? <FieldError message={error} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  label: { ...typography.subhead },
  field: {
    minHeight: Math.max(52, touchTarget.android),
    borderRadius: radii.md,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    justifyContent: 'center',
  },
  value: { ...typography.body },
});
