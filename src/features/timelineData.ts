import type { Contact, Service, Session } from '@/db/schema';
import { formatMonthYear } from '@/lib/dates';

export type TimelineItem =
  | { kind: 'session'; key: string; date: string; session: Session; serviceName: string }
  | { kind: 'contact'; key: string; date: string; contact: Contact };

export type TypeFilter = 'all' | 'sessions' | 'contacts';

export type TimelineFilters = {
  /** null = all services. Contacts belong to no service, so a service filter hides them. */
  serviceId: number | null;
  type: TypeFilter;
};

export const NO_FILTERS: TimelineFilters = { serviceId: null, type: 'all' };

export type TimelineSection = { key: string; title: string; data: TimelineItem[] };

const createdAt = (i: TimelineItem) => (i.kind === 'session' ? i.session : i.contact).createdAt;
const rowId = (i: TimelineItem) => (i.kind === 'session' ? i.session.id : i.contact.id);

/** Newest first: date, then creation time, then id (sessions before contacts on a full tie). */
export function compareNewestFirst(a: TimelineItem, b: TimelineItem): number {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  const ca = createdAt(a);
  const cb = createdAt(b);
  if (ca !== cb) return ca < cb ? 1 : -1;
  if (a.kind !== b.kind) return a.kind === 'session' ? -1 : 1;
  return rowId(b) - rowId(a);
}

export function buildTimelineItems(
  sessions: Session[],
  contacts: Contact[],
  services: Service[],
): TimelineItem[] {
  const names = new Map(services.map((s) => [s.id, s.name]));
  const items: TimelineItem[] = [
    ...sessions.map((session) => ({
      kind: 'session' as const,
      key: `s${session.id}`,
      date: session.date,
      session,
      serviceName: names.get(session.serviceId) ?? 'Service',
    })),
    ...contacts.map((contact) => ({
      kind: 'contact' as const,
      key: `c${contact.id}`,
      date: contact.date,
      contact,
    })),
  ];
  return items.sort(compareNewestFirst);
}

export function filterTimeline(items: TimelineItem[], f: TimelineFilters): TimelineItem[] {
  return items.filter((i) => {
    if (f.type === 'sessions' && i.kind !== 'session') return false;
    if (f.type === 'contacts' && i.kind !== 'contact') return false;
    if (f.serviceId !== null) return i.kind === 'session' && i.session.serviceId === f.serviceId;
    return true;
  });
}

export const hasActiveFilters = (f: TimelineFilters) => f.serviceId !== null || f.type !== 'all';

/** Groups items (already sorted newest first) into calendar-month sections, keeping order. */
export function groupByMonth(items: TimelineItem[]): TimelineSection[] {
  const sections: TimelineSection[] = [];
  for (const item of items) {
    const key = item.date.slice(0, 7);
    const last = sections[sections.length - 1];
    if (last && last.key === key) last.data.push(item);
    else sections.push({ key, title: formatMonthYear(key), data: [item] });
  }
  return sections;
}
