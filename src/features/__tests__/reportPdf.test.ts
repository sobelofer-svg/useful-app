import { writeFileSync } from 'fs';

import type { ReportData } from '../reportData';
import { buildReportHtml, escapeHtml, footerText } from '../reportPdf';

const PIXEL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const data: ReportData = {
  childName: 'Sam <b>"Q"</b> & Co',
  iepStartDate: '2026-09-01',
  iepEndDate: '2027-08-31',
  range: { start: '2026-09-01', end: '2026-12-09' },
  hasServices: true,
  rows: [
    {
      serviceId: 1,
      serviceName: 'Speech <script>alert(1)</script>',
      provider: 'Ms. <i>Lee</i>',
      setting: 'Pull-out',
      promisedMinutes: 1080.5,
      deliveredMinutes: 690,
      deliveredCount: 23,
      partialMinutes: 45,
      partialCount: 3,
      missedCount: 4,
    },
    {
      serviceId: 2,
      serviceName: 'Occupational therapy',
      provider: null,
      setting: null,
      promisedMinutes: 480,
      deliveredMinutes: 300,
      deliveredCount: 10,
      partialMinutes: 0,
      partialCount: 0,
      missedCount: 1,
    },
  ],
  entries: [
    {
      kind: 'session',
      key: 's1',
      date: '2026-09-08',
      serviceName: 'Speech <script>alert(1)</script>',
      status: 'delivered',
      minutes: 30,
      note: 'Worked on "r" sounds\nSecond line <i>x</i>',
      photoPath: 'attachments/a.png',
    },
    {
      kind: 'session',
      key: 's2',
      date: '2026-09-15',
      serviceName: 'Occupational therapy',
      status: 'missed',
      minutes: 0,
      note: null,
      photoPath: null,
    },
    {
      kind: 'contact',
      key: 'c1',
      date: '2026-09-20',
      typeLabel: 'Email',
      person: "Ms. O'Neil & team",
      note: 'Asked when make-up sessions could be scheduled.',
      photoPath: 'attachments/shot.png',
    },
  ],
  invalidCount: 2,
};

const html = (over = {}) => buildReportHtml({ data, generatedOn: '2026-12-09', ...over });

describe('escapeHtml', () => {
  it('escapes the five special characters', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;',
    );
  });
});

describe('buildReportHtml', () => {
  it('escapes all user text', () => {
    const out = html();
    expect(out).not.toContain('<script>');
    expect(out).not.toContain('<b>"Q"</b>');
    expect(out).toContain('Sam &lt;b&gt;&quot;Q&quot;&lt;/b&gt; &amp; Co');
    expect(out).toContain('Speech &lt;script&gt;alert(1)&lt;/script&gt;');
    expect(out).toContain('Ms. O&#39;Neil &amp; team');
    expect(out).toContain('Worked on &quot;r&quot; sounds<br>Second line &lt;i&gt;x&lt;/i&gt;');
  });

  it('contains the cover facts, tables and footer', () => {
    const out = html();
    expect(out).toContain('Sep 1, 2026 to Aug 31, 2027');
    expect(out).toContain('Sep 1, 2026 to Dec 9, 2026');
    expect(out).toContain('Generated on</td><td>Dec 9, 2026');
    expect(out).toContain('1,081 min');
    expect(out).toContain('690 min (23)');
    expect(out).toContain('Session not logged as delivered');
    expect(out).toContain('Contact: Email');
    expect(out).toContain(footerText('2026-12-09'));
    expect(out).toContain('Not legal advice. Generated on Dec 9, 2026.');
    expect(out).toContain('position: fixed');
    expect(out).toContain('2 entries could not be read and were left out.');
    expect(out.indexOf('Sep 8, 2026')).toBeLessThan(out.indexOf('Sep 20, 2026'));
  });

  it('uses neutral wording only', () => {
    expect(html()).not.toMatch(/\b(owed|remaining|behind|failed|deficit)\b/i);
  });

  it('shows no photo notes when photos are not requested', () => {
    const out = html();
    expect(out).not.toContain('<img');
    expect(out).not.toContain('Photo attached');
  });

  it('embeds photos as data URIs and marks ones that were not embedded', () => {
    const out = html({ photos: { s1: PIXEL }, photosOmitted: 1 });
    expect(out).toContain(`<img class="entry-photo" alt="Attached photo" src="${PIXEL}">`);
    expect(out).toContain('Photo attached (not shown)');
    expect(out).toContain('1 photo was not included in this file.');
  });

  it('refuses anything that is not an image data URI', () => {
    const out = html({ photos: { s1: 'javascript:alert(1)', c1: 'data:text/html;base64,AAAA' } });
    expect(out).not.toContain('javascript:');
    expect(out).not.toContain('data:text/html');
    expect(out).not.toContain('<img');
  });

  it('adds an @page margin only when asked (Android)', () => {
    expect(html({ atPageMargin: true })).toContain('@page { margin: 40px; }');
    expect(html()).toContain('@page { margin: 0; }');
  });

  it('keeps the layout frame rule off the data tables', () => {
    // A descendant `table.frame td` rule stripped padding and borders from every data cell.
    const css = html().split('<style>')[1].split('</style>')[0];
    expect(css).not.toMatch(/table\.frame\s+td\b/);
    expect(css).toContain('table.frame > tbody > tr > td, table.frame > tfoot > tr > td');
  });

  it('wraps long unbroken text instead of pushing columns off the page', () => {
    const out = html();
    expect(out).toMatch(/table\.data \{[^}]*table-layout: fixed/);
    expect(out).toMatch(/table\.data th, table\.data td \{[^}]*overflow-wrap: anywhere/);
    expect(out).toMatch(/table\.frame \{[^}]*table-layout: fixed/);
    expect(out).toContain('<colgroup>');
  });

  it('handles empty services and entries', () => {
    const out = buildReportHtml({
      data: { ...data, rows: [], hasServices: false, entries: [], invalidCount: 0 },
      generatedOn: '2026-12-09',
    });
    expect(out).toContain('No services are set up.');
    expect(out).toContain('No sessions or contacts were logged in this date range.');
    expect(out).toContain('Not legal advice');
  });

  it('shows provider and setting under the service name, escaped, only when set', () => {
    const out = html();
    expect(out).toContain('<div class="small muted">Ms. &lt;i&gt;Lee&lt;/i&gt;, Pull-out</div>');
    expect(out.match(/class="small muted"/g)).toHaveLength(1);
  });

  it('says no services have entries when only archived services are out of range', () => {
    const out = buildReportHtml({
      data: { ...data, rows: [], hasServices: true },
      generatedOn: '2026-12-09',
    });
    expect(out).toContain('No services have entries in this range.');
  });

  it('puts Not legal advice in the cover and at the end, besides the fixed footer', () => {
    const out = html();
    expect(out).toContain('<p style="margin-top:8pt"><strong>Not legal advice.</strong></p>');
    expect(out).toContain(`<p class="muted closing">${footerText('2026-12-09')}</p>`);
    expect(out.indexOf('closing">')).toBeGreaterThan(out.indexOf('Dated sessions and contacts'));
  });

  // iOS (WKWebView + UIPrintPageRenderer) does not repeat `position: fixed` elements per page,
  // but WebKit and Chromium both repeat a table header group at the top of every printed page.
  it('repeats the Not legal advice line on every page through the frame table header', () => {
    const out = html();
    const frame = out.slice(out.indexOf('<table class="frame">'));
    expect(frame.indexOf('<thead>')).toBeGreaterThan(-1);
    expect(frame.indexOf('<thead>')).toBeLessThan(frame.indexOf('<tbody>'));
    const head = frame.slice(frame.indexOf('<thead>'), frame.indexOf('</thead>'));
    expect(head).toContain(footerText('2026-12-09'));
    expect(out).toMatch(/thead \{[^}]*display: table-header-group/);
  });

  it('matches the stored structure', () => {
    expect(html({ photos: { s1: PIXEL } })).toMatchSnapshot();
  });

  // Writes a sample for a visual check: SAMPLE_OUT=/tmp/report-sample.html npx jest reportPdf
  it('writes a sample file when SAMPLE_OUT is set', () => {
    const out = process.env.SAMPLE_OUT;
    if (!out) return;
    const many = Array.from({ length: 45 }, (_, i) => ({
      kind: 'session' as const,
      key: `m${i}`,
      date: `2026-10-${String((i % 28) + 1).padStart(2, '0')}`,
      serviceName: i % 2 ? 'Speech' : 'Occupational therapy',
      status: (['delivered', 'partial', 'missed'] as const)[i % 3],
      minutes: i % 3 === 2 ? 0 : 30,
      note: i % 4 === 0 ? 'Session held in the resource room; worked on listed goals.' : null,
      photoPath: null,
    }));
    const sample = buildReportHtml({
      data: { ...data, entries: [...data.entries, ...many] },
      generatedOn: '2026-12-09',
      photos: { s1: PIXEL },
      atPageMargin: true,
    });
    writeFileSync(out, sample);
  });
});
