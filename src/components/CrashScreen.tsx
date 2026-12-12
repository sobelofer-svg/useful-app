import { Platform, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { platformFeatures } from '@/lib/platformFeatures';
import { spacing, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const { dataPlace } = platformFeatures(Platform.OS);

type Props = {
  onRetry: () => void;
  title?: string;
  message?: string;
};

/**
 * Neutral fallback for unexpected errors. Deliberately takes no error object:
 * messages and stacks can contain child data, so nothing from the error is shown.
 */
export function CrashScreen({
  onRetry,
  title = 'Something went wrong',
  message = `Your logs are still saved ${dataPlace}.`,
}: Props) {
  const { c } = useTheme();
  return (
    <View testID="crash-screen" style={[styles.center, { backgroundColor: c.background }]}>
      <Text accessibilityRole="header" style={[styles.title, { color: c.text }]}>
        {title}
      </Text>
      <Text style={[styles.body, { color: c.textSecondary }]}>{message}</Text>
      <View style={styles.action}>
        <Button label="Try again" accessibilityLabel="Try again" onPress={onRetry} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.sm,
  },
  title: { ...typography.title2, textAlign: 'center' },
  body: { ...typography.body, textAlign: 'center' },
  action: { marginTop: spacing.lg, alignSelf: 'stretch' },
});
