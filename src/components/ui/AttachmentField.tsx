import { useState } from 'react';
import { Image, Linking, Platform, StyleSheet, Text, View } from 'react-native';

import {
  pickImage,
  useAttachmentUri,
  type AttachmentState,
  type PickSource,
} from '@/lib/attachments';
import { ValidationError } from '@/db/validate';
import { platformFeatures } from '@/lib/platformFeatures';
import { radii, spacing, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { Button } from './Button';
import { FieldError } from './TextField';

type Props = {
  label: string;
  value: AttachmentState;
  /** Receives an updater so a late picker result merges with the current form state. */
  onChange: (update: (prev: AttachmentState) => AttachmentState) => void;
  testID?: string;
};

/** Optional photo field: thumbnail with remove, plus library and camera pickers. */
const showCamera = platformFeatures(Platform.OS).camera;

export function AttachmentField({ label, value, onChange, testID = 'attachment' }: Props) {
  const { c } = useTheme();
  const [error, setError] = useState<string | undefined>();
  const [denied, setDenied] = useState(false);
  const storedUri = useAttachmentUri(value.pendingUri ? null : value.path);
  const uri = value.pendingUri ?? storedUri;
  const hasPhoto = !!(value.pendingUri ?? value.path);

  const pick = async (source: PickSource) => {
    setError(undefined);
    setDenied(false);
    try {
      const result = await pickImage(source);
      if (result.status === 'picked') onChange((prev) => ({ ...prev, pendingUri: result.uri }));
      else if (result.status === 'denied') {
        setError(
          source === 'camera'
            ? 'Camera access is off. You can turn it on in your phone settings.'
            : 'Photo access is off. You can turn it on in your phone settings.',
        );
        setDenied(true);
      }
    } catch (e) {
      setError(
        e instanceof ValidationError
          ? e.message
          : 'Could not open the photo picker. Please try again.',
      );
    }
  };

  return (
    <View style={styles.wrap}>
      <Text style={[styles.label, { color: c.text }]}>{label}</Text>
      {hasPhoto ? (
        <View style={styles.preview}>
          {uri ? (
            <Image
              source={{ uri }}
              accessible
              accessibilityRole="image"
              accessibilityLabel="Attached photo"
              style={[styles.thumb, { borderColor: c.border, backgroundColor: c.track }]}
              testID={`${testID}-thumb`}
            />
          ) : null}
          <View style={styles.flex}>
            <Button
              label="Remove photo"
              variant="destructive"
              compact
              onPress={() => onChange(() => ({ path: null, pendingUri: null }))}
              testID={`${testID}-remove`}
            />
          </View>
        </View>
      ) : null}
      <View style={styles.row}>
        <View style={styles.flex}>
          <Button
            label={hasPhoto ? 'Replace' : 'Choose photo'}
            accessibilityLabel={
              hasPhoto ? 'Replace photo from library' : 'Choose photo from library'
            }
            variant="secondary"
            compact
            onPress={() => pick('library')}
            testID={`${testID}-library`}
          />
        </View>
        {showCamera ? (
          <View style={styles.flex}>
            <Button
              label="Take photo"
              variant="secondary"
              compact
              onPress={() => pick('camera')}
              testID={`${testID}-camera`}
            />
          </View>
        ) : null}
      </View>
      {error ? <FieldError message={error} /> : null}
      {denied ? (
        <Button
          label="Open Settings"
          variant="text"
          compact
          onPress={() => void Linking.openSettings()}
          testID={`${testID}-settings`}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  label: { ...typography.subhead },
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: spacing.sm },
  preview: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  thumb: { width: 96, height: 96, borderRadius: radii.md, borderWidth: 1 },
});
