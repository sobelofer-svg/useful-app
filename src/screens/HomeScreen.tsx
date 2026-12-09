import { useCallback, useEffect, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { ProgressRow } from '@/components/ui/ProgressBar';
import { useRepos } from '@/db/RepoContext';
import type { Child } from '@/db/schema';
import { buildServiceCards, type ServiceCardData } from '@/features/homeData';
import { frequencyLabel } from '@/features/serviceForm';
import { formatYmd, todayYmd } from '@/lib/dates';
import { useRefreshOnFocus } from '@/lib/useRefreshOnFocus';
import { elevation, radii, spacing, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = {
  onLog: (serviceId: number) => void;
  onOpenService: (serviceId: number) => void;
  onAddService: () => void;
};

export function HomeScreen({ onLog, onOpenService, onAddService }: Props) {
  const repos = useRepos();
  const { c, scheme } = useTheme();
  const [child, setChild] = useState<Child | undefined>();
  const [cards, setCards] = useState<ServiceCardData[]>([]);

  const load = useCallback(() => {
    const ch = repos.child.list()[0];
    setChild(ch);
    if (!ch) return setCards([]);
    setCards(
      buildServiceCards(ch, repos.service.listByChild(ch.id), repos.session.list(), todayYmd()),
    );
  }, [repos]);

  useRefreshOnFocus(load);

  // "Today" and month totals can be stale after the app sat in the background past midnight.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') load();
    });
    return () => sub.remove();
  }, [load]);

  if (!child) return <View style={[styles.flex, { backgroundColor: c.background }]} />;

  return (
    <ScrollView
      style={[styles.flex, { backgroundColor: c.background }]}
      contentContainerStyle={styles.content}
    >
      <View style={styles.header}>
        <Text accessibilityRole="header" style={[styles.name, { color: c.text }]}>
          {child.name}
        </Text>
        <Text style={[styles.dates, { color: c.textSecondary }]}>
          IEP {formatYmd(child.iepStartDate)} to {formatYmd(child.iepEndDate)}
        </Text>
      </View>

      {cards.length === 0 ? (
        <View style={styles.empty}>
          <Text style={[styles.emptyTitle, { color: c.text }]}>Add your first service</Text>
          <Text style={[styles.emptyBody, { color: c.textSecondary }]}>
            Track the minutes in your child&apos;s IEP.
          </Text>
          <Button
            label="Add service"
            onPress={onAddService}
            testID="empty-add"
            style={styles.full}
          />
        </View>
      ) : (
        cards.map(({ service, month, iepToDate, lastLoggedDate }) => {
          const details =
            `${service.minutesRequired} min ${frequencyLabel(service.frequency)}` +
            (service.provider ? ` · ${service.provider}` : '') +
            (service.setting ? ` · ${service.setting}` : '');
          return (
            // The card is not one accessibility element: grouping it would hide the Log button
            // and progress bars from VoiceOver. The title block carries the "open timeline" action.
            <Pressable
              key={service.id}
              accessible={false}
              onPress={() => onOpenService(service.id)}
              style={[
                styles.card,
                { backgroundColor: c.surface, borderColor: c.border },
                scheme === 'light' ? elevation.card : null,
              ]}
            >
              <View style={styles.cardHead}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${service.name}, ${details.replace(/ · /g, ', ')}`}
                  accessibilityHint="Opens the timeline for this service"
                  onPress={() => onOpenService(service.id)}
                  style={styles.flex}
                  testID={`open-${service.id}`}
                >
                  <Text style={[styles.cardTitle, { color: c.text }]}>{service.name}</Text>
                  <Text style={[styles.sub, { color: c.textSecondary }]}>{details}</Text>
                </Pressable>
                <Button
                  label="Log"
                  accessibilityLabel={`Log a session for ${service.name}`}
                  variant="secondary"
                  compact
                  onPress={() => onLog(service.id)}
                  testID={`log-${service.id}`}
                />
              </View>
              <ProgressRow
                title="This month"
                a11yName={`${service.name} this month`}
                logged={month.loggedMinutes}
                promised={month.promisedMinutes}
              />
              {iepToDate ? (
                <ProgressRow
                  title="Since IEP start"
                  a11yName={`${service.name} since IEP start`}
                  logged={iepToDate.loggedMinutes}
                  promised={iepToDate.promisedMinutes}
                />
              ) : (
                <Text style={[styles.sub, { color: c.textSecondary }]}>
                  IEP starts {formatYmd(child.iepStartDate)}
                </Text>
              )}
              <Text style={[styles.foot, { color: c.textSecondary }]}>
                {lastLoggedDate ? `Last logged ${formatYmd(lastLoggedDate)}` : 'Nothing logged yet'}
              </Text>
            </Pressable>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.md },
  header: { gap: spacing.xs, marginBottom: spacing.sm },
  name: { ...typography.title1 },
  dates: { ...typography.subhead },
  card: { borderWidth: 1, borderRadius: radii.lg, padding: spacing.lg, gap: spacing.md },
  cardHead: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  cardTitle: { ...typography.headline },
  sub: { ...typography.subhead },
  foot: { ...typography.footnote },
  empty: {
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xxl,
    maxWidth: 320,
    alignSelf: 'center',
    width: '100%',
  },
  emptyTitle: { ...typography.title2, textAlign: 'center' },
  emptyBody: { ...typography.body, textAlign: 'center' },
  full: { alignSelf: 'stretch' },
});
