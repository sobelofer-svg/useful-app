import { StyleSheet, Text, View, useColorScheme } from 'react-native';

import { colors, radii, spacing, typography } from '@/theme/tokens';

export const NOT_LEGAL_ADVICE_BODY =
  'This app records minutes promised and minutes logged. It does not interpret your IEP or tell you what to do.';

export function NotLegalAdvice() {
  const c = colors[useColorScheme() === 'dark' ? 'dark' : 'light'];
  return (
    <View
      accessible
      accessibilityRole="text"
      style={[styles.box, { backgroundColor: c.surface, borderColor: c.border }]}
    >
      <Text style={[styles.title, { color: c.text }]}>Not legal advice</Text>
      <Text style={[styles.body, { color: c.textSecondary }]}>{NOT_LEGAL_ADVICE_BODY}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: radii.lg, padding: spacing.lg, gap: spacing.xs },
  title: { ...typography.headline },
  body: { ...typography.footnote },
});
