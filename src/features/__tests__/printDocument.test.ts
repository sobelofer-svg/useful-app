import { buildPrintDocument, printTitle } from '../printDocument';
import { buildPrepSheetHtml } from '../prepSheet';
import { buildReportHtml } from '../reportPdf';
import { prepSheetFileName, reportFileName } from '../exportReport';
import type { ReportData } from '../reportData';

const data: ReportData = {
  childName: 'Sam <b>',
  iepStartDate: '2026-01-01',
  iepEndDate: '2026-12-31',
  range: { start: '2026-01-01', end: '2026-03-14' },
  rows: [],
  entries: [],
  invalidCount: 0,
  hasServices: false,
} as unknown as ReportData;

describe('buildPrintDocument', () => {
  const html = buildReportHtml({ data, generatedOn: '2026-03-14', atPageMargin: true });

  it('sets the title to the dated file name without .pdf', () => {
    const doc = buildPrintDocument(html, printTitle(reportFileName('2026-03-14')));
    expect(doc).toContain('<title>IEP-report-2026-03-14</title>');
    expect(doc.match(/<title>/g)).toHaveLength(1);
  });

  it('uses the matching prep sheet name', () => {
    const prep = buildPrepSheetHtml({ data, generatedOn: '2026-03-14', atPageMargin: true });
    const doc = buildPrintDocument(prep, printTitle(prepSheetFileName('2026-03-14')));
    expect(doc).toContain('<title>IEP-meeting-prep-2026-03-14</title>');
  });

  it('keeps the @page margin and puts "Not legal advice" in the repeating footer and header', () => {
    const doc = buildPrintDocument(html, 'IEP-report-2026-03-14');
    expect(doc).toContain('@page { margin: 40px; }');
    expect(doc).toMatch(/<div class="footer">Not legal advice\./);
    expect(doc).toMatch(/<thead><tr><td><div class="running-head">Not legal advice\./);
    expect(doc).toContain('.footer { position: fixed; bottom: 0');
  });

  it('escapes the title and inserts one when missing', () => {
    expect(buildPrintDocument('<html><head></head></html>', 'a<b>')).toContain(
      '<title>a&lt;b&gt;</title>',
    );
  });
});
