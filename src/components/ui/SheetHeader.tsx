import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { spacing, touchTarget, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** Grabber, Cancel on the left and a centered title for modal sheets. */
export function SheetHeader({ title, onCancel }: { title: string; onCancel: () => void }) {
  const { c } = useTheme();
  return (
    <>
      <View style={[styles.grabber, { backgroundColor: c.border }]} />
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancel"
          onPress={onCancel}
          hitSlop={8}
          style={styles.cancel}
        >
          <Text style={[styles.cancelText, { color: c.primary }]}>Cancel</Text>
        </Pressable>
        <Text accessibilityRole="header" style={[styles.title, { color: c.text }]}>
          {title}
        </Text>
        <View style={styles.cancel} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  grabber: { width: 36, height: 5, borderRadius: 3, alignSelf: 'center', marginTop: -spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cancel: {
    minWidth: 72,
    minHeight: Platform.OS === 'android' ? touchTarget.android : touchTarget.min,
    justifyContent: 'center',
  },
  cancelText: { ...typography.body },
  title: { ...typography.headline, textAlign: 'center' },
});
