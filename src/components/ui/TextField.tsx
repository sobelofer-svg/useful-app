import { useEffect, useId, useState } from 'react';
import {
  AccessibilityInfo,
  InputAccessoryView,
  Keyboard,
  Pressable,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';

import { radii, spacing, touchTarget, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = Pick<
  TextInputProps,
  | 'value'
  | 'placeholder'
  | 'keyboardType'
  | 'multiline'
  | 'autoCapitalize'
  | 'maxLength'
  | 'editable'
> & {
  label: string;
  onChangeText: (v: string) => void;
  error?: string;
  helper?: string;
  testID?: string;
};

export function TextField({ label, error, helper, testID, multiline, editable, ...rest }: Props) {
  const { c } = useTheme();
  const [focused, setFocused] = useState(false);
  const accessoryId = useId();
  // iOS number pads have no Done key; add a toolbar button so the keyboard can be dismissed.
  const needsDone = Platform.OS === 'ios' && rest.keyboardType === 'number-pad';
  const borderColor = error ? c.error : focused ? c.focus : c.inputBorder;
  return (
    <View style={styles.wrap}>
      <Text style={[styles.label, { color: c.text }]}>{label}</Text>
      <TextInput
        {...rest}
        testID={testID}
        editable={editable}
        multiline={multiline}
        accessibilityLabel={label}
        accessibilityHint={helper}
        accessibilityState={{ disabled: editable === false }}
        placeholderTextColor={c.textSecondary}
        inputAccessoryViewID={needsDone ? accessoryId : undefined}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[
          styles.input,
          multiline && styles.multiline,
          {
            backgroundColor: editable === false ? c.disabledBg : c.surface,
            color: editable === false ? c.disabledText : c.text,
            borderColor,
            borderWidth: focused && !error ? 2 : 1,
          },
        ]}
      />
      {needsDone ? (
        <InputAccessoryView nativeID={accessoryId}>
          <View
            style={[
              styles.accessory,
              { backgroundColor: c.surfaceRaised, borderTopColor: c.border },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Done"
              onPress={() => Keyboard.dismiss()}
              style={styles.done}
            >
              <Text style={[styles.doneText, { color: c.primary }]}>Done</Text>
            </Pressable>
          </View>
        </InputAccessoryView>
      ) : null}
      {error ? <FieldError message={error} /> : null}
      {!error && helper ? (
        <Text style={[styles.helper, { color: c.textSecondary }]}>{helper}</Text>
      ) : null}
    </View>
  );
}

export function FieldError({ message }: { message: string }) {
  const { c } = useTheme();
  const spoken = `Error: ${message}`;
  // accessibilityRole="alert" and live regions are not announced on iOS, so announce explicitly.
  useEffect(() => {
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(spoken);
  }, [spoken]);
  return (
    <Text
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      accessibilityLabel={spoken}
      style={[styles.helper, { color: c.error }]}
    >
      {'ⓘ '}
      {message}
    </Text>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  label: { ...typography.subhead },
  input: {
    minHeight: 52,
    borderRadius: radii.md,
    paddingHorizontal: spacing.lg,
    ...typography.body,
  },
  multiline: { minHeight: 96, paddingTop: spacing.md, textAlignVertical: 'top' },
  helper: { ...typography.footnote },
  accessory: {
    alignItems: 'flex-end',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.lg,
  },
  done: { minHeight: touchTarget.min, justifyContent: 'center', paddingHorizontal: spacing.sm },
  doneText: { ...typography.button },
});
