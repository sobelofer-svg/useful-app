import { Ionicons } from '@expo/vector-icons';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { Pressable, SectionList, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { ChoiceChips } from '@/components/ui/ChoiceChips';
import { EmptyState } from '@/components/ui/EmptyState';
import { useRepos } from '@/db/RepoContext';
import type { Contact, ContactType, Service, Session } from '@/db/schema';
import { contactTypeLabel } from '@/features/contactForm';
import {
  NO_FILTERS,
  buildTimelineItems,
  filterTimeline,
  groupByMonth,
  hasActiveFilters,
  type TimelineItem,
  type TypeFilter,
} from '@/features/timelineData';
import { formatMinutes, formatYmd } from '@/lib/dates';
import { useRefreshOnFocus } from '@/lib/useRefreshOnFocus';
import { radii, spacing, statusColors, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = {
  /** Service filter requested by a Home card tap. */
  serviceId?: number;
  /**
   * Changes on every Home card tap (even for the same service), so a repeat tap re-applies the
   * filter after the parent cleared it.
   */
  serviceRequest?: string;
  onAddContact: () => void;
  onOpenSession: (sessionId: number) => void;
  onOpenContact: (contactId: number) => void;
};

const ALL = 'all';
const TYPE_OPTIONS: readonly { value: TypeFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'sessions', label: 'Sessions' },
  { value: 'contacts', label: 'Contacts' },
];

const CONTACT_ICONS: Record<ContactType, keyof typeof Ionicons.glyphMap> = {
  email: 'mail-outline',
  call: 'call-outline',
  meeting: 'people-outline',
  other: 'chatbubble-outline',
};

export function TimelineScreen({
  serviceId,
  serviceRequest,
  onAddContact,
  onOpenSession,
  onOpenContact,
}: Props) {
  const repos = useRepos();
  const { c } = useTheme();
  const [services, setServices] = useState<Service[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [filters, setFilters] = useState({ ...NO_FILTERS, serviceId: serviceId ?? null });

  const load = useCallback(() => {
    const child = repos.child.list()[0];
    setServices(child ? repos.service.listByChild(child.id, { includeArchived: true }) : []);
    setContacts(child ? repos.contact.listByChild(child.id) : []);
    setSessions(child ? repos.session.listByChild(child.id) : []);
  }, [repos]);
  useRefreshOnFocus(load);

  // A new Home card tap (another service, or the same one again) replaces the service filter.
  const request = `${serviceId ?? ''}|${serviceRequest ?? ''}`;
  const [seenRequest, setSeenRequest] = useState(request);
  if (seenRequest !== request) {
    setSeenRequest(request);
    if (serviceId !== undefined) setFilters({ type: 'all', serviceId });
  }

  // An unknown service (deleted) is treated as "all services".
  const activeServiceId =
    filters.serviceId !== null && services.some((s) => s.id === filters.serviceId)
      ? filters.serviceId
      : null;
  const active = {
    serviceId: activeServiceId,
    type: activeServiceId !== null && filters.type === 'contacts' ? ('all' as const) : filters.type,
  };

  const allItems = useMemo(
    () => buildTimelineItems(sessions, contacts, services),
    [sessions, contacts, services],
  );
  const sections = useMemo(
    () => groupByMonth(filterTimeline(allItems, active)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allItems, active.serviceId, active.type],
  );

  const header = (
    <View style={styles.header}>
      <Button label="Add contact" icon="add" onPress={onAddContact} testID="add-contact" />
      {services.length > 1 || activeServiceId !== null ? (
        <ChoiceChips
          label="Service"
          options={[
            { value: ALL, label: 'All services' },
            ...services.map((s) => ({ value: String(s.id), label: s.name })),
          ]}
          value={activeServiceId === null ? ALL : String(activeServiceId)}
          onChange={(v) =>
            setFilters((f) => {
              const next = v === ALL ? null : Number(v);
              return {
                ...f,
                serviceId: next,
                type: next !== null && f.type === 'contacts' ? 'all' : f.type,
              };
            })
          }
        />
      ) : null}
      <ChoiceChips
        label="Show"
        options={
          // Contacts have no service, so that chip would always be empty while a service is chosen.
          activeServiceId === null
            ? TYPE_OPTIONS
            : TYPE_OPTIONS.map((o) => ({ ...o, disabled: o.value === 'contacts' }))
        }
        value={active.type}
        onChange={(type) => setFilters((f) => ({ ...f, type }))}
      />
    </View>
  );

  const empty =
    allItems.length === 0 ? (
      <TimelineEmpty
        icon="time-outline"
        title="No sessions logged yet"
        body="Sessions and school contacts you add will appear here."
      />
    ) : (
      <TimelineEmpty
        icon="funnel-outline"
        title="Nothing matches these filters"
        body="Try a different service or type."
        action={
          hasActiveFilters(active) ? (
            <Button
              label="Clear filters"
              variant="secondary"
              onPress={() => setFilters(NO_FILTERS)}
              testID="clear-filters"
            />
          ) : null
        }
      />
    );

  return (
    <SectionList
      style={{ backgroundColor: c.background }}
      contentContainerStyle={styles.content}
      sections={sections}
      keyExtractor={(i) => i.key}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      renderSectionHeader={({ section }) => (
        <Text accessibilityRole="header" style={[styles.month, { color: c.textSecondary }]}>
          {section.title}
        </Text>
      )}
      renderItem={({ item, index, section }) => (
        <TimelineRow
          item={item}
          first={index === 0}
          last={index === section.data.length - 1}
          onPress={() =>
            item.kind === 'session'
              ? onOpenSession(item.session.id)
              : onOpenContact(item.contact.id)
          }
        />
      )}
    />
  );
}

function TimelineEmpty({
  icon,
  title,
  body,
  action,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <EmptyState icon={icon} title={title} body={body}>
      {action}
    </EmptyState>
  );
}

function TimelineRow({
  item,
  first,
  last,
  onPress,
}: {
  item: TimelineItem;
  first: boolean;
  last: boolean;
  onPress: () => void;
}) {
  const { c, scheme } = useTheme();
  const shape = {
    backgroundColor: c.surface,
    borderColor: c.border,
    borderTopLeftRadius: first ? radii.lg : 0,
    borderTopRightRadius: first ? radii.lg : 0,
    borderBottomLeftRadius: last ? radii.lg : 0,
    borderBottomRightRadius: last ? radii.lg : 0,
    borderTopWidth: first ? 1 : 0,
    borderBottomWidth: 1,
  };

  if (item.kind === 'session') {
    const { session, serviceName } = item;
    const status = statusColors[scheme][session.status];
    const minutes = `${formatMinutes(session.minutes)} min`;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${serviceName}, ${formatYmd(item.date)}, ${minutes}, Status: ${status.label}${session.note ? `, ${truncateNote(session.note)}` : ''}${session.photoPath ? ', has photo' : ''}`}
        accessibilityHint="Opens this session to edit"
        onPress={onPress}
        style={[styles.row, shape]}
        testID={`row-${item.key}`}
      >
        <View style={styles.flex}>
          <Text style={[styles.rowTitle, { color: c.text }]}>{serviceName}</Text>
          <Text style={[styles.rowSub, { color: c.textSecondary }]}>
            {formatYmd(item.date)} · {minutes}
          </Text>
          {session.note ? (
            <Text numberOfLines={2} style={[styles.rowSub, { color: c.textSecondary }]}>
              {session.note}
            </Text>
          ) : null}
        </View>
        {session.photoPath ? (
          <Ionicons name="attach-outline" size={20} color={c.textSecondary} />
        ) : null}
        <View style={[styles.badge, { backgroundColor: status.bg }]}>
          <Ionicons
            name={status.icon as keyof typeof Ionicons.glyphMap}
            size={16}
            color={status.fg}
          />
          <Text maxFontSizeMultiplier={1.3} style={[styles.badgeText, { color: status.fg }]}>
            {status.label}
          </Text>
        </View>
      </Pressable>
    );
  }

  const { contact } = item;
  const type = contactTypeLabel(contact.type);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${type} contact, ${formatYmd(item.date)}${contact.person ? `, ${contact.person}` : ''}, ${truncateNote(contact.note)}${contact.attachmentPath ? ', has attachment' : ''}`}
      accessibilityHint="Opens this contact to edit"
      onPress={onPress}
      style={[styles.row, shape]}
      testID={`row-${item.key}`}
    >
      <View style={[styles.tile, { backgroundColor: c.primaryTint }]}>
        <Ionicons name={CONTACT_ICONS[contact.type]} size={22} color={c.primary} />
      </View>
      <View style={styles.flex}>
        <Text style={[styles.rowTitle, { color: c.text }]}>{type} contact</Text>
        <Text style={[styles.rowSub, { color: c.textSecondary }]}>
          {formatYmd(item.date)}
          {contact.person ? ` · ${contact.person}` : ''}
        </Text>
        <Text numberOfLines={2} style={[styles.rowSub, { color: c.textSecondary }]}>
          {contact.note}
        </Text>
      </View>
      {contact.attachmentPath ? (
        <Ionicons name="attach-outline" size={20} color={c.textSecondary} />
      ) : null}
    </Pressable>
  );
}

/** Spoken row labels carry at most the first 80 characters of a note. */
export function truncateNote(note: string): string {
  const chars = Array.from(note.trim());
  return chars.length > 80 ? `${chars.slice(0, 80).join('')}...` : chars.join('');
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: spacing.lg, flexGrow: 1 },
  header: { gap: spacing.md, marginBottom: spacing.sm },
  month: {
    ...typography.caption,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderLeftWidth: 1,
    borderRightWidth: 1,
  },
  tile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { ...typography.headline },
  rowSub: { ...typography.subhead },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  badgeText: { ...typography.footnote, fontWeight: '600' },
});
