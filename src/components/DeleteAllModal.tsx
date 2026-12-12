import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { platformFeatures } from '@/lib/platformFeatures';
import { radii, spacing, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

export const DELETE_CONFIRM_WORD = 'DELETE';

const fromPlace = platformFeatures(Platform.OS).isWeb ? 'from this browser' : 'from this phone';

/** Pure: does the typed text confirm deletion? Exact word, surrounding spaces ignored. */
export const isDeleteConfirmed = (text: string) => text.trim() === DELETE_CONFIRM_WORD;

/** Second confirmation step: the parent must type DELETE. */
export function DeleteAllModal({
  visible,
  busy,
  onCancel,
  onConfirm,
}: {
  visible: boolean;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const { c } = useTheme();
  const [text, setText] = useState('');
  const close = () => {
    setText('');
    onCancel();
  };
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <KeyboardAvoidingView
        style={[styles.backdrop, { backgroundColor: c.overlay }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          testID="delete-modal-scroll"
        >
          <View style={[styles.sheet, { backgroundColor: c.surfaceRaised }]}>
            <Text accessibilityRole="header" style={[styles.title, { color: c.text }]}>
              Delete all data?
            </Text>
            <Text style={[styles.body, { color: c.textSecondary }]}>
              This permanently removes your child, services, sessions, contacts, photos and settings{' '}
              {fromPlace}. It cannot be undone.
            </Text>
            <TextField
              label={`Type ${DELETE_CONFIRM_WORD} to confirm`}
              value={text}
              onChangeText={setText}
              autoCapitalize="characters"
              testID="delete-confirm-input"
            />
            <Button
              testID="delete-confirm"
              label="Delete everything"
              variant="destructive"
              disabled={!isDeleteConfirmed(text)}
              loading={busy}
              onPress={onConfirm}
            />
            <Button label="Cancel" variant="text" disabled={busy} onPress={close} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: spacing.lg },
  sheet: { borderRadius: radii.lg, padding: spacing.lg, gap: spacing.md },
  title: { ...typography.title2 },
  body: { ...typography.callout },
});
