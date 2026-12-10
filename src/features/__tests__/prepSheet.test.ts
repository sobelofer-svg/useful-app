import type { ReportData, ReportEntry } from '../reportData';
import {
  PREP_MAX_NOT_DELIVERED,
  PREP_MAX_NOTES,
  PREP_QUESTION_LINES,
  buildPrepSheetData,
  buildPrepSheetHtml,
  clip,
} from '../prepSheet';

const session = (
  id: number,
  date: string,
  status: 'delivered' | 'partial' | 'missed',
  note: string | null = null,
): ReportEntry => ({
  kind: 'session',
  key: `s${id}`,
  date,
  serviceName: 'Speech',
  status,
  minutes: status === 'missed' ? 0 : 30,
  note,
  photoPath: null,
});

const base: ReportData = {
  childName: 'Sam <b>&</b>',
  iepStartDate: '2026-09-01',
  iepEndDate: '2027-08-31',
  range: { start: '2026-09-01', end: '2026-12-09' },
  hasServices: true,
  rows: [
    {
      serviceId: 1,
      serviceName: 'Speech <script>',
      provider: 'Ms. Lee',
      setting: 'Pull-out',
      promisedMinutes: 600,
      deliveredMinutes: 450,
      deliveredCount: 15,
      partialMinutes: 20,
      partialCount: 1,
      missedCount: 3,
    },
  ],
  entries: [
    session(1, '2026-09-08', 'delivered', 'Worked on <r> sounds'),
    session(2, '2026-09-15', 'missed'),
    {
      kind: 'contact',
      key: 'c1',
      date: '2026-09-20',
      typeLabel: 'Email',
      person: 'Ms. Lee',
      note: 'Asked about the schedule.',
      photoPath: 'attachments/x.png',
    },
  ],
  invalidCount: 0,
};

const html = (data: ReportData = base) => buildPrepSheetHtml({ data, generatedOn: '2026-12-09' });

describe('clip', () => {
  it('keeps short text and flattens whitespace', () => {
    expect(clip('  a\n b  ', 10)).toBe('a b');
  });
  it('cuts long text on a word boundary with an ellipsis', () => {
    const out = clip('one two three four five six', 15);
    expect(out.length).toBeLessThanOrEqual(15);
    expect(out).toBe('one two three…');
  });
});

describe('buildPrepSheetData', () => {
  it('lists sessions not logged as delivered and notes from sessions and contacts', () => {
    const d = buildPrepSheetData(base);
    expect(d.notDelivered).toEqual([{ date: '2026-09-15', label: 'Speech' }]);
    expect(d.notes.map((n) => n.label)).toEqual(['Speech', 'Email, Ms. Lee']);
    expect(d.notDeliveredMore).toBe(0);
    expect(d.notesMore).toBe(0);
  });

  it('keeps only the most recent items, oldest first, and counts the rest', () => {
    const entries: ReportEntry[] = [];
    for (let i = 1; i <= 20; i++) {
      const day = String(i).padStart(2, '0');
      entries.push(session(i, `2026-10-${day}`, 'missed', `note ${i}`));
    }
    const d = buildPrepSheetData({ ...base, entries });
    expect(d.notDelivered).toHaveLength(PREP_MAX_NOT_DELIVERED);
    expect(d.notDelivered[0].date).toBe(`2026-10-${20 - PREP_MAX_NOT_DELIVERED + 1}`);
    expect(d.notDelivered.at(-1)!.date).toBe('2026-10-20');
    expect(d.notDeliveredMore).toBe(20 - PREP_MAX_NOT_DELIVERED);
    expect(d.notes).toHaveLength(PREP_MAX_NOTES);
    expect(d.notesMore).toBe(20 - PREP_MAX_NOTES);
  });

  it('skips blank notes', () => {
    const d = buildPrepSheetData({
      ...base,
      entries: [session(1, '2026-09-08', 'delivered', '  ')],
    });
    expect(d.notes).toEqual([]);
  });
});

describe('buildPrepSheetHtml', () => {
  it('has the title, facts, sections and question lines', () => {
    const out = html();
    expect(out).toContain('<h1>Meeting prep sheet</h1>');
    expect(out).toContain('<title>IEP meeting prep sheet</title>');
    expect(out).toContain('Minutes promised and logged');
    expect(out).toContain('Sessions not logged as delivered');
    expect(out).toContain('My recent notes');
    expect(out).toContain('My questions for the meeting');
    expect(out.match(/class="line"/g)).toHaveLength(PREP_QUESTION_LINES);
    expect(out).toContain('Sep 15, 2026');
    expect(out).toContain('600 min');
    expect(out).toContain('450 min (15)');
  });

  it('says "Not legal advice" with the generated-on date', () => {
    const out = html();
    expect(out).toContain('<strong>Not legal advice.</strong>');
    expect(out).toContain('Not legal advice. Generated on Dec 9, 2026.');
  });

  it('escapes all user text', () => {
    const out = html();
    expect(out).not.toContain('<script>');
    expect(out).not.toContain('<b>&</b>');
    expect(out).toContain('Speech &lt;script&gt;');
    expect(out).toContain('Worked on &lt;r&gt; sounds');
  });

  it('uses neutral wording only: no derived differences or advice', () => {
    const out = html().toLowerCase();
    for (const word of [
      'owed',
      'owe ',
      'shortfall',
      'behind',
      'deficit',
      'violation',
      'should',
      'remaining',
      'compensatory',
    ]) {
      expect(out).not.toContain(word);
    }
  });

  it('shows empty-state lines and the "more" note', () => {
    const empty = html({ ...base, rows: [], entries: [] });
    expect(empty).toContain('No services have entries in this range.');
    expect(empty).toContain('None logged in this date range.');
    expect(empty).toContain('No notes in this date range.');

    const entries = Array.from({ length: PREP_MAX_NOT_DELIVERED + 1 }, (_, i) =>
      session(i + 1, `2026-10-${String(i + 1).padStart(2, '0')}`, 'missed'),
    );
    expect(html({ ...base, entries })).toContain('1 earlier date is not shown here.');
  });

  it('mentions entries that could not be read', () => {
    expect(html({ ...base, invalidCount: 2 })).toContain('2 entries could not be read');
  });
});
