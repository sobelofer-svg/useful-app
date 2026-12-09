import { StyleSheet, Text } from 'react-native';

import { NotLegalAdvice } from '@/components/NotLegalAdvice';
import { Button } from '@/components/ui/Button';
import { FormScreen } from '@/components/ui/Screen';
import { typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** Placeholder: reminders, app lock, backup and delete-all arrive in Milestone 4. */
export function SettingsScreen({
  onEditChild,
  onEditServices,
}: {
  onEditChild: () => void;
  onEditServices: () => void;
}) {
  const { c } = useTheme();
  return (
    <FormScreen>
      <Text style={[styles.hint, { color: c.textSecondary }]}>More settings are coming soon.</Text>
      <Button label="Edit child" variant="secondary" onPress={onEditChild} />
      <Button label="Edit services" variant="secondary" onPress={onEditServices} />
      <NotLegalAdvice />
    </FormScreen>
  );
}

const styles = StyleSheet.create({ hint: { ...typography.body } });
