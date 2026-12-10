import { Ionicons } from '@expo/vector-icons';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormScreen } from '@/components/ui/Screen';
import { useRepos } from '@/db/RepoContext';
import type { Service } from '@/db/schema';
import { frequencyLabel } from '@/features/serviceForm';
import { serviceIconName } from '@/lib/serviceIcon';
import { useRefreshOnFocus } from '@/lib/useRefreshOnFocus';
import { elevation, radii, spacing, touchTarget, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

export function ServicesScreen({
  onEdit,
  onAdd,
  onDone,
}: {
  onEdit: (id: number) => void;
  onAdd: () => void;
  onDone: () => void;
}) {
  const repos = useRepos();
  const { c, scheme } = useTheme();
  const [list, setList] = useState<Service[]>([]);
  const [loaded, setLoaded] = useState(false);

  useRefreshOnFocus(
    useCallback(() => {
      const child = repos.child.list()[0];
      setList(child ? repos.service.listByChild(child.id) : []);
      setLoaded(true);
    }, [repos]),
  );

  return (
    <FormScreen
      footer={
        <>
          <Button label="Add service" variant="secondary" onPress={onAdd} testID="add-service" />
          <Button label="Done" onPress={onDone} testID="done" />
        </>
      }
    >
      {loaded && list.length === 0 ? (
        <EmptyState
          icon="clipboard-outline"
          body="No services yet. Add each service from the IEP, such as Speech or OT."
        />
      ) : null}
      {list.map((s) => (
        <Pressable
          key={s.id}
          accessibilityRole="button"
          accessibilityLabel={`Edit ${s.name}, ${s.minutesRequired} minutes ${frequencyLabel(s.frequency)}`}
          onPress={() => onEdit(s.id)}
          style={[
            styles.row,
            {
              backgroundColor: c.surface,
              borderColor: c.border,
              borderWidth: scheme === 'dark' ? 1 : 0,
            },
            scheme === 'light' ? elevation.card : null,
          ]}
        >
          <View style={[styles.tile, { backgroundColor: c.primaryTint }]}>
            <Ionicons name={serviceIconName(s.name)} size={22} color={c.primary} />
          </View>
          <View style={styles.rowText}>
            <Text style={[styles.rowTitle, { color: c.text }]}>{s.name}</Text>
            <Text style={[styles.rowSub, { color: c.textSecondary }]}>
              {s.minutesRequired} min {frequencyLabel(s.frequency)}
              {s.provider ? ` · ${s.provider}` : ''}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={c.textSecondary} />
        </Pressable>
      ))}
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  tile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    minHeight: 64,
    borderRadius: radii.lg,
    padding: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  rowText: { flex: 1, minHeight: touchTarget.min, justifyContent: 'center' },
  rowTitle: { ...typography.headline },
  rowSub: { ...typography.subhead },
});
