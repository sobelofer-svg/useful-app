import type { Child, Contact, Service, Session } from '@/db/schema';

import { buildPrepSheetHtml } from '../prepSheet';
import { buildReportData, invalidNote, resolveRange, validateCustomRange } from '../reportData';
import { buildReportHtml } from '../reportPdf';

const child: Child = {
  id: 1,
  name: 'Sam',
  iepStartDate: '2026-09-01',
  iepEndDate: '2027-08-31',
  createdAt: '2026-08-01T00:00:00Z',
};
const svc = (id: number, name: string, over: Partial<Service> = {}): Service => ({
  id,
  childId: 1,
  name,
  minutesRequired: 70,
  frequency: 'week',
  provider: null,
  setting: null,
  startDate: '2026-09-01',
  endDate: null,
  archived: false,
  sortOrder: id,
  ...over,
});
const ses = (
  id: number,
  serviceId: number,
  date: string,
  over: Partial<Session> = {},
): Session => ({
  id,
  serviceId,
  date,
  status: 'delivered',
  minutes: 30,
  note: null,
  photoPath: null,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  ...over,
});
const con = (id: number, date: string, over: Partial<Contact> = {}): Contact => ({
  id,
  childId: 1,
  date,
  type: 'email',
  person: null,
  note: 'Asked about schedule',
  attachmentPath: null,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  ...over,
});

describe('resolveRange', () => {
  const custom = { start: '2026-10-01', end: '2026-10-15' };
  it('resolves presets', () => {
    expect(resolveRange('this_month', child, '2026-12-09', custom)).toEqual({
      status: 'ok',
      range: { start: '2026-12-01', end: '2026-12-31' },
    });
    expect(resolveRange('last_month', child, '2026-12-09', custom)).toEqual({
      status: 'ok',
      range: { start: '2026-11-01', end: '2026-11-30' },
    });
    expect(resolveRange('iep_to_date', child, '2026-12-09', custom)).toEqual({
      status: 'ok',
      range: { start: '2026-09-01', end: '2026-12-09' },
    });
    expect(resolveRange('custom', child, '2026-12-09', custom)).toEqual({
      status: 'ok',
      range: custom,
    });
  });
  it('reports an IEP that has not started', () => {
    expect(resolveRange('iep_to_date', child, '2026-08-15', custom)).toEqual({
      status: 'iep_not_started',
    });
  });
  it('rejects a custom range with start after end', () => {
    const r = resolveRange('custom', child, '2026-12-09', {
      start: '2026-11-02',
      end: '2026-11-01',
    });
    expect(r.status).toBe('invalid');
  });
});

describe('validateCustomRange', () => {
  it('accepts equal and ordered dates', () => {
    expect(validateCustomRange('2026-11-01', '2026-11-01')).toBeNull();
    expect(validateCustomRange('2026-11-01', '2026-11-30')).toBeNull();
  });
  it('rejects bad input', () => {
    expect(validateCustomRange('2026-11-02', '2026-11-01')).toMatch(/on or before/);
    expect(validateCustomRange('nope', '2026-11-01')).toMatch(/start/);
    expect(validateCustomRange('2026-11-01', '2026-02-30')).toMatch(/end/);
  });
});

describe('buildReportData', () => {
  const range = { start: '2026-10-01', end: '2026-10-31' };

  it('summarizes each service and lists entries oldest first', () => {
    const data = buildReportData({
      child,
      services: [svc(1, 'Speech'), svc(2, 'OT', { minutesRequired: 31, frequency: 'month' })],
      sessions: [
        ses(1, 1, '2026-10-20'),
        ses(2, 1, '2026-10-06', { status: 'partial', minutes: 15 }),
        ses(3, 1, '2026-10-13', { status: 'missed', minutes: 0 }),
        ses(4, 1, '2026-09-30'),
        ses(5, 2, '2026-10-06', { minutes: 20 }),
      ],
      contacts: [con(1, '2026-10-06'), con(2, '2026-11-01')],
      range,
    });
    expect(data.childName).toBe('Sam');
    expect(data.rows).toEqual([
      {
        serviceId: 1,
        serviceName: 'Speech',
        provider: null,
        setting: null,
        promisedMinutes: 310,
        deliveredMinutes: 30,
        deliveredCount: 1,
        partialMinutes: 15,
        partialCount: 1,
        missedCount: 1,
      },
      {
        serviceId: 2,
        serviceName: 'OT',
        provider: null,
        setting: null,
        promisedMinutes: 31,
        deliveredMinutes: 20,
        deliveredCount: 1,
        partialMinutes: 0,
        partialCount: 0,
        missedCount: 0,
      },
    ]);
    expect(data.entries.map((e) => e.key)).toEqual(['s2', 's5', 'c1', 's3', 's1']);
    expect(data.invalidCount).toBe(0);
  });

  it('counts unreadable rows and leaves them out', () => {
    const data = buildReportData({
      child,
      services: [svc(1, 'Speech')],
      sessions: [
        ses(1, 1, '2026-10-06'),
        ses(2, 1, 'garbage'),
        ses(3, 1, '2026-10-07', { status: 'bogus' as Session['status'] }),
      ],
      contacts: [con(1, '2026-13-40')],
      range,
    });
    expect(data.invalidCount).toBe(3);
    expect(data.entries.map((e) => e.key)).toEqual(['s1']);
    expect(data.rows[0].deliveredCount).toBe(1);
  });

  it('keeps archived services that have data and drops empty ones', () => {
    const data = buildReportData({
      child,
      services: [
        svc(1, 'Old', { archived: true, endDate: '2026-09-15' }),
        svc(2, 'Unused', { archived: true, startDate: '2027-01-01' }),
      ],
      sessions: [],
      contacts: [],
      range: { start: '2026-09-01', end: '2026-09-30' },
    });
    expect(data.rows.map((r) => r.serviceName)).toEqual(['Old']);
  });

  it('uses inclusive bounds, keeps archived services with sessions and drops other children', () => {
    const data = buildReportData({
      child,
      services: [svc(1, 'Speech'), svc(2, 'Old OT', { archived: true, startDate: '2027-01-01' })],
      sessions: [
        ses(1, 1, '2026-09-30'),
        ses(2, 1, '2026-10-01'),
        ses(3, 1, '2026-10-31', { status: 'partial', minutes: 10 }),
        ses(4, 1, '2026-11-01'),
        ses(5, 2, '2026-10-15', { minutes: 25 }),
        ses(6, 99, '2026-10-15'), // service of another child
      ],
      contacts: [con(1, '2026-10-01'), con(2, '2026-10-31'), con(3, '2026-09-30')],
      range,
    });
    expect(data.rows.map((r) => [r.serviceName, r.deliveredMinutes, r.partialMinutes])).toEqual([
      ['Speech', 30, 10],
      ['Old OT', 25, 0],
    ]);
    expect(data.entries.map((e) => e.key)).toEqual(['s2', 'c1', 's5', 's3', 'c2']);
  });

  it('handles no services', () => {
    const data = buildReportData({ child, services: [], sessions: [], contacts: [], range });
    expect(data.rows).toEqual([]);
    expect(data.entries).toEqual([]);
  });

  it('never uses owed-style wording or fields', () => {
    const data = buildReportData({
      child,
      services: [svc(1, 'Speech')],
      sessions: [],
      contacts: [],
      range,
    });
    expect(JSON.stringify(data)).not.toMatch(/owed|remaining|behind|short/i);
  });
});

describe('invalidNote', () => {
  it('uses neutral singular and plural wording', () => {
    expect(invalidNote(1)).toBe('1 entry could not be read and was left out.');
    expect(invalidNote(3)).toBe('3 entries could not be read and were left out.');
  });
});

describe('malformed service dates and provider details', () => {
  const range = { start: '2026-12-01', end: '2026-12-31' };
  it('skips a service with a malformed start or end date and counts it', () => {
    const out = buildReportData({
      child,
      services: [
        svc(1, 'Good'),
        svc(2, 'Bad start', { startDate: 'oops' }),
        svc(3, 'Bad end', { endDate: '2026-13-45' }),
      ],
      sessions: [],
      contacts: [],
      range,
    });
    expect(out.rows.map((r) => r.serviceName)).toEqual(['Good']);
    expect(out.invalidCount).toBe(2);
    expect(out.hasServices).toBe(true);
  });

  it('carries provider and setting, trimmed, null when blank', () => {
    const out = buildReportData({
      child,
      services: [svc(1, 'A', { provider: ' Ms. Lee ', setting: '  ' })],
      sessions: [],
      contacts: [],
      range,
    });
    expect(out.rows[0]).toMatchObject({ provider: 'Ms. Lee', setting: null });
  });

  it('keeps hasServices true when only an archived service with no data exists', () => {
    const out = buildReportData({
      child,
      services: [svc(1, 'Old', { archived: true, endDate: '2026-10-01' })],
      sessions: [],
      contacts: [],
      range,
    });
    expect(out.rows).toEqual([]);
    expect(out.hasServices).toBe(true);
  });
});

describe('promised minutes are rounded once, at display', () => {
  it('7 min per IEP period over 26 of 365 days shows 0 min on the report PDF and prep sheet', () => {
    // Exact 7 * 26 / 365 = 0.4986. Pre-rounding to 0.50 used to print "1 min".
    const data = buildReportData({
      child,
      services: [svc(1, 'Speech', { minutesRequired: 7, frequency: 'iep_period' })],
      sessions: [],
      contacts: [],
      range: { start: '2026-09-01', end: '2026-09-26' },
    });
    expect(data.rows[0].promisedMinutes).toBeCloseTo((7 * 26) / 365, 12);
    const pdf = buildReportHtml({ data, generatedOn: '2026-09-26' });
    expect(pdf).toContain('<td class="num">0 min</td>');
    expect(pdf).not.toContain('<td class="num">1 min</td>');
    const prep = buildPrepSheetHtml({ data, generatedOn: '2026-09-26' });
    expect(prep).toContain('Promised <b>0 min</b>');
  });
});
