import { StyleSheet, View, useColorScheme } from 'react-native';

import { NotLegalAdvice } from '@/components/NotLegalAdvice';
import { PlaceholderScreen } from '@/components/PlaceholderScreen';
import { colors, spacing } from '@/theme/tokens';

export default function ReportScreen() {
  const c = colors[useColorScheme() === 'dark' ? 'dark' : 'light'];
  return (
    <View style={[styles.container, { backgroundColor: c.background }]}>
      <PlaceholderScreen title="Report" />
      <NotLegalAdvice />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: spacing.lg },
});
