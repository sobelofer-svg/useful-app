import type { Contact, Service, Session } from '@/db/schema';

import { contactFormToInput, newContactForm, validateContactForm } from '../contactForm';
import {
  NO_FILTERS,
  buildTimelineItems,
  filterTimeline,
  groupByMonth,
  hasActiveFilters,
} from '../timelineData';

const svc = (id: number, name: string): Service => ({
  id,
  childId: 1,
  name,
  minutesRequired: 30,
  frequency: 'week',
  provider: null,
  setting: null,
  startDate: '2026-09-01',
  endDate: null,
  archived: false,
  sortOrder: 0,
});
const ses = (id: number, serviceId: number, date: string, createdAt = '2026-01-01T00:00:00Z') =>
  ({
    id,
    serviceId,
    date,
    status: 'delivered',
    minutes: 30,
    note: null,
    photoPath: null,
    createdAt,
    updatedAt: createdAt,
  }) as Session;
const con = (id: number, date: string, createdAt = '2026-01-01T00:00:00Z') =>
  ({
    id,
    childId: 1,
    date,
    type: 'email',
    person: null,
    note: 'n',
    attachmentPath: null,
    createdAt,
    updatedAt: createdAt,
  }) as Contact;

const services = [svc(1, 'Speech'), svc(2, 'OT')];
const items = buildTimelineItems(
  [
    ses(1, 1, '2026-10-05'),
    ses(2, 2, '2026-12-01'),
    ses(3, 1, '2026-12-01', '2026-12-02T00:00:00Z'),
  ],
  [con(1, '2026-11-30'), con(2, '2026-10-31')],
  services,
);

describe('buildTimelineItems', () => {
  it('sorts newest first, ties by creation time, and names services', () => {
    expect(items.map((i) => i.key)).toEqual(['s3', 's2', 'c1', 'c2', 's1']);
    expect(items[0]).toMatchObject({ kind: 'session', serviceName: 'Speech' });
  });
  it('is empty for no data', () => {
    expect(buildTimelineItems([], [], [])).toEqual([]);
    expect(groupByMonth([])).toEqual([]);
  });
  it('falls back to a generic name for an unknown service', () => {
    const [i] = buildTimelineItems([ses(9, 99, '2026-10-01')], [], []);
    expect(i).toMatchObject({ serviceName: 'Service' });
  });
});

describe('filterTimeline', () => {
  it('returns everything with no filters', () => {
    expect(filterTimeline(items, NO_FILTERS)).toHaveLength(5);
    expect(hasActiveFilters(NO_FILTERS)).toBe(false);
  });
  it('filters by type', () => {
    expect(filterTimeline(items, { serviceId: null, type: 'sessions' }).map((i) => i.key)).toEqual([
      's3',
      's2',
      's1',
    ]);
    expect(filterTimeline(items, { serviceId: null, type: 'contacts' }).map((i) => i.key)).toEqual([
      'c1',
      'c2',
    ]);
  });
  it('a service filter shows only that service sessions', () => {
    const f = { serviceId: 2, type: 'all' as const };
    expect(filterTimeline(items, f).map((i) => i.key)).toEqual(['s2']);
    expect(hasActiveFilters(f)).toBe(true);
  });
  it('service plus contacts type is empty', () => {
    expect(filterTimeline(items, { serviceId: 1, type: 'contacts' })).toEqual([]);
  });
});

describe('groupByMonth', () => {
  it('groups by calendar month in order with readable titles', () => {
    const sections = groupByMonth(items);
    expect(sections.map((s) => [s.key, s.title, s.data.length])).toEqual([
      ['2026-12', 'December 2026', 2],
      ['2026-11', 'November 2026', 1],
      ['2026-10', 'October 2026', 2],
    ]);
  });
  it('separates the same month in different years', () => {
    const s = groupByMonth(
      buildTimelineItems([ses(1, 1, '2027-01-02'), ses(2, 1, '2026-01-02')], [], services),
    );
    expect(s.map((x) => x.title)).toEqual(['January 2027', 'January 2026']);
  });
});

describe('contact form', () => {
  it('requires a note and rejects future dates', () => {
    const f = newContactForm('2026-12-09');
    expect(validateContactForm(f, '2026-12-09')).toEqual({ note: expect.any(String) });
    expect(validateContactForm({ ...f, note: 'x', date: '2026-12-10' }, '2026-12-09')).toEqual({
      date: expect.any(String),
    });
    expect(validateContactForm({ ...f, note: 'x' }, '2026-12-09')).toEqual({});
  });
  it('trims and nulls empty person', () => {
    expect(
      contactFormToInput({ ...newContactForm('2026-12-09'), person: ' ', note: ' hi ' }),
    ).toEqual({ type: 'email', date: '2026-12-09', person: null, note: 'hi' });
  });
});
