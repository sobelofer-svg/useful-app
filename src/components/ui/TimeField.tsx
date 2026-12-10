import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { displayReminderTime, formatReminderTime, parseReminderTime } from '@/features/reminders';
import { radii, spacing, touchTarget, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = {
  label: string;
  value: string; // HH:mm, 24 hour
  onChange: (time: string) => void;
  testID?: string;
};

/** Native time picker: dialog on Android, inline wheel on iOS. */
export function TimeField({ label, value, onChange, testID }: Props) {
  const { c, scheme } = useTheme();
  const [open, setOpen] = useState(false);
  const t = parseReminderTime(value) ?? { hour: 16, minute: 0 };
  const date = new Date(2000, 0, 1, t.hour, t.minute);
  const pick = (d: Date) => onChange(formatReminderTime(d.getHours(), d.getMinutes()));

  const press = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({ value: date, mode: 'time', onValueChange: (_e, d) => pick(d) });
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
        accessibilityLabel={`${label}, ${displayReminderTime(value)}`}
        accessibilityHint="Opens a time picker"
        accessibilityState={{ expanded: open }}
        onPress={press}
        style={[styles.field, { backgroundColor: c.surface, borderColor: c.inputBorder }]}
      >
        <Text style={[styles.value, { color: c.text }]}>{displayReminderTime(value)}</Text>
      </Pressable>
      {open && Platform.OS !== 'android' ? (
        <DateTimePicker
          value={date}
          mode="time"
          display="spinner"
          themeVariant={scheme}
          onValueChange={(_e, d) => pick(d)}
        />
      ) : null}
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
