import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import {
  AppState,
  PixelRatio,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { ReminderNudge } from '@/components/ReminderNudge';
import { platformFeatures } from '@/lib/platformFeatures';
import { WebComingSoon } from '@/components/WebComingSoon';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ProgressRow } from '@/components/ui/ProgressBar';
import { SectionLabel } from '@/components/ui/SectionLabel';
import { useRepos } from '@/db/RepoContext';
import type { Child } from '@/db/schema';
import { buildServiceCards, type ServiceCardData } from '@/features/homeData';
import { dismissReminderSuggestion, shouldSuggestReminder } from '@/features/reminderSuggestion';
import { frequencyLabel } from '@/features/serviceForm';
import { formatYmd, todayYmd } from '@/lib/dates';
import { serviceIconName } from '@/lib/serviceIcon';
import { useRefreshOnFocus } from '@/lib/useRefreshOnFocus';
import { elevation, radii, spacing, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = {
  onLog: (serviceId: number) => void;
  onOpenService: (serviceId: number) => void;
  onAddService: () => void;
  /** Opens Settings, where the weekly reminder is set up. */
  onSetUpReminder?: () => void;
};

const features = platformFeatures(Platform.OS);

export function HomeScreen({ onLog, onOpenService, onAddService, onSetUpReminder }: Props) {
  const repos = useRepos();
  const { c, scheme } = useTheme();
  const [child, setChild] = useState<Child | undefined>();
  const [cards, setCards] = useState<ServiceCardData[]>([]);
  const [suggestReminder, setSuggestReminder] = useState(false);

  const load = useCallback(() => {
    const ch = repos.child.list()[0];
    setChild(ch);
    if (!ch) {
      setSuggestReminder(false);
      return setCards([]);
    }
    const built = buildServiceCards(
      ch,
      repos.service.listByChild(ch.id),
      repos.session.list(),
      todayYmd(),
    );
    setCards(built);
    setSuggestReminder(
      shouldSuggestReminder(
        repos,
        built.some((card) => card.lastLoggedDate),
      ),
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

  // At the largest text sizes, stack the footer text above a full-width Log button.
  const stackFoot = PixelRatio.getFontScale() > 1.5;

  return (
    <ScrollView
      style={[styles.flex, { backgroundColor: c.background }]}
      contentContainerStyle={styles.content}
    >
      <View style={[styles.heroShadow, scheme === 'light' ? elevation.card : null]}>
        <View style={[styles.hero, { backgroundColor: c.hero }]}>
          {/* Decorative rings; hidden from screen readers. */}
          <View
            pointerEvents="none"
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
            style={[styles.ringLg, { borderColor: c.heroTile }]}
          />
          <View
            pointerEvents="none"
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
            style={[styles.ringSm, { backgroundColor: c.heroTile }]}
          />
          <View
            style={[styles.avatar, { backgroundColor: c.heroTile }]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Text style={[styles.avatarText, { color: c.onHero }]}>
              {Array.from(child.name.trim())[0]?.toUpperCase() ?? ''}
            </Text>
          </View>
          <View style={styles.heroText}>
            <Text accessibilityRole="header" style={[styles.name, { color: c.onHero }]}>
              {child.name}
            </Text>
            <Text style={[styles.dates, { color: c.onHeroMuted }]}>
              IEP {formatYmd(child.iepStartDate)} to {formatYmd(child.iepEndDate)}
            </Text>
          </View>
        </View>
      </View>

      {cards.length === 0 ? (
        <EmptyState
          icon="clipboard-outline"
          title="Add your first service"
          body="Track the minutes in your child's IEP."
        >
          <Button
            label="Add service"
            onPress={onAddService}
            testID="empty-add"
            style={styles.full}
          />
        </EmptyState>
      ) : (
        <SectionLabel>Services</SectionLabel>
      )}
      {cards.map(({ service, month, iepToDate, lastLoggedDate }) => {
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
              {
                backgroundColor: c.surface,
                borderColor: c.border,
                borderWidth: scheme === 'dark' ? 1 : 0,
              },
              scheme === 'light' ? elevation.card : null,
            ]}
          >
            <View style={styles.cardHead}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${service.name}, ${details.replace(/ · /g, ', ')}`}
                accessibilityHint="Opens the timeline for this service"
                onPress={() => onOpenService(service.id)}
                style={styles.openRow}
                testID={`open-${service.id}`}
              >
                <View style={[styles.tile, { backgroundColor: c.primaryTint }]}>
                  <Ionicons name={serviceIconName(service.name)} size={24} color={c.primary} />
                </View>
                <View style={styles.flex}>
                  <Text style={[styles.cardTitle, { color: c.text }]}>{service.name}</Text>
                  <Text style={[styles.sub, { color: c.textSecondary }]}>{details}</Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={c.textSecondary} />
              </Pressable>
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
            <View style={[styles.footRow, stackFoot && styles.footRowStacked]}>
              <Text
                style={[styles.foot, stackFoot ? null : styles.flex, { color: c.textSecondary }]}
              >
                {lastLoggedDate ? `Last logged ${formatYmd(lastLoggedDate)}` : 'Nothing logged yet'}
              </Text>
              <Button
                label="Log"
                icon="add"
                accessibilityLabel={`Log a session for ${service.name}`}
                variant="primary"
                compact
                style={stackFoot ? styles.full : undefined}
                onPress={() => onLog(service.id)}
                testID={`log-${service.id}`}
              />
            </View>
          </Pressable>
        );
      })}
      {features.reminders && suggestReminder && onSetUpReminder ? (
        <ReminderNudge
          onSetUp={onSetUpReminder}
          onDismiss={() => {
            dismissReminderSuggestion(repos);
            setSuggestReminder(false);
          }}
        />
      ) : null}
      {features.webComingSoon && cards.length > 0 ? <WebComingSoon /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.md },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    borderRadius: radii.lg,
    padding: spacing.xl,
    overflow: 'hidden',
  },
  heroShadow: { borderRadius: radii.lg, marginBottom: spacing.sm },
  ringLg: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    borderWidth: 18,
    right: -80,
    top: -100,
  },
  ringSm: {
    position: 'absolute',
    width: 64,
    height: 64,
    borderRadius: 32,
    right: 36,
    bottom: -30,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { ...typography.title2, fontWeight: '700' },
  // Keep text clear of the decorative rings in the right part of the card.
  heroText: { flex: 1, gap: spacing.xs, paddingRight: '25%' },
  name: { ...typography.title1 },
  dates: { ...typography.subhead },
  card: { borderRadius: radii.lg, padding: spacing.lg, gap: spacing.lg },
  footRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  footRowStacked: { flexDirection: 'column', alignItems: 'stretch' },
  cardHead: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  openRow: { flex: 1, flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  tile: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { ...typography.headline },
  sub: { ...typography.subhead },
  foot: { ...typography.footnote },
  full: { alignSelf: 'stretch' },
});
