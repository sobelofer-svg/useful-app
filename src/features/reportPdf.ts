import { NOT_LEGAL_ADVICE_BODY } from '@/components/NotLegalAdvice';
import { formatMinutes, formatYmd } from '@/lib/dates';

import { invalidNote, type ReportData, type ReportEntry } from './reportData';

/**
 * Pure HTML builder for the PDF report. No I/O: photos arrive as ready-made data URIs.
 *
 * Footer on every page ("Not legal advice" + generated-on date):
 * - The footer is a `position: fixed; bottom: 0` element. Chromium (Android WebView) repeats
 *   fixed elements on every printed page. iOS is NOT guaranteed: expo-print 58 (ios/
 *   ExpoPrintToFile.swift) loads the HTML in a WKWebView and paginates it with
 *   `UIPrintPageRenderer` + `webView.viewPrintFormatter()` (or `UIMarkupTextPrintFormatter`
 *   when `useMarkupFormatter` is set). That path is UIKit pagination of the web content, not
 *   the browser print engine, and neither Expo nor Apple documents per-page repetition of
 *   fixed elements or `@page` support there (WebKit prints fixed elements on the first page
 *   only). So the fixed footer is a best effort on iOS. What does repeat on every page in both
 *   WebKit and Chromium print layout is a table header group: the frame table's `<thead>` holds
 *   the same line, so every page carries "Not legal advice" at its top whatever the footer does.
 *   The cover line and the closing line at the end of the document are extra in-flow copies.
 * - Space for it is reserved by a `<tfoot>` spacer on a wrapping table. `table-footer-group`
 *   repeats at the bottom of every printed page in WebKit and Chromium, so body text never
 *   runs under the footer. A bare `@page` bottom margin would not do this, because fixed
 *   elements are laid out inside the page area, not in the margin.
 * - Page margins: expo-print has a `margins` option on iOS only, and on Android margins come
 *   from `@page`. So `atPageMargin` is true for Android (emit `@page { margin }`) and false for
 *   iOS (margins passed to printToFileAsync instead), which avoids doubling them.
 */

export type ReportHtmlInput = {
  data: ReportData;
  /** `YYYY-MM-DD` the report was generated. */
  generatedOn: string;
  /** Data URIs keyed by `ReportEntry.key`. Empty or omitted when photos are not included. */
  photos?: Record<string, string>;
  /** Number of photos left out (too large or unreadable); stated neutrally in the report. */
  photosOmitted?: number;
  /** Emit an `@page` margin (Android). On iOS pass margins to printToFileAsync instead. */
  atPageMargin?: boolean;
};

export const PAGE_MARGIN_PX = 40;

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Escaped text with line breaks kept. */
const text = (value: string) => escapeHtml(value).replace(/\r?\n/g, '<br>');

const SAFE_DATA_URI = /^data:image\/(jpeg|png|gif|webp);base64,[A-Za-z0-9+/=]+$/;

const STATUS_LABEL = {
  delivered: 'Delivered',
  partial: 'Partial',
  missed: 'Session not logged as delivered',
} as const;

/** Always in the text flow (cover and end of document), in addition to the fixed footer. */
export const NOT_LEGAL_ADVICE_LINE = 'Not legal advice.';

export const footerText = (generatedOn: string) =>
  `Not legal advice. Generated on ${formatYmd(generatedOn)}.`;

const CSS = (atPageMargin: boolean) => `
${atPageMargin ? `@page { margin: ${PAGE_MARGIN_PX}px; }` : '@page { margin: 0; }'}
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body { font-family: -apple-system, Roboto, Helvetica, Arial, sans-serif; font-size: 11pt; line-height: 1.4; color: #14202B; }
h1 { font-size: 22pt; margin: 0 0 4pt; }
h2 { font-size: 14pt; margin: 20pt 0 8pt; break-after: avoid; page-break-after: avoid; }
p { margin: 0 0 6pt; }
.muted { color: #4A5866; }
table.data { width: 100%; table-layout: fixed; border-collapse: collapse; }
table.data th, table.data td { border: 1px solid #D9DEE5; padding: 5pt 6pt; text-align: left; vertical-align: top; font-size: 10pt; overflow-wrap: anywhere; word-break: break-word; }
table.data th { background: #F6F7F9; }
table.data .num { text-align: right; font-variant-numeric: tabular-nums; }
table.data td.date { white-space: nowrap; }
tr { break-inside: avoid; page-break-inside: avoid; }
.facts td { border: 0; padding: 2pt 12pt 2pt 0; font-size: 11pt; overflow-wrap: anywhere; word-break: break-word; }
.facts td.muted { white-space: nowrap; }
.entry-photo { display: block; max-width: 140px; max-height: 140px; margin-top: 4pt; border: 1px solid #D9DEE5; }
.note { margin-top: 3pt; }
.closing { margin-top: 14pt; }
.small { font-size: 9pt; }
table.frame { width: 100%; table-layout: fixed; border-collapse: collapse; }
table.frame > tbody > tr, table.frame > tfoot > tr { break-inside: auto; page-break-inside: auto; }
table.frame > thead > tr > td, table.frame > tbody > tr > td, table.frame > tfoot > tr > td { padding: 0; border: 0; }
thead { display: table-header-group; }
tfoot { display: table-footer-group; }
.running-head { padding-bottom: 6pt; margin-bottom: 6pt; border-bottom: 1px solid #D9DEE5; font-size: 9pt; color: #4A5866; }
.footer-spacer { height: 34pt; }
.footer { position: fixed; bottom: 0; left: 0; right: 0; height: 28pt; border-top: 1px solid #D9DEE5; padding-top: 6pt; font-size: 9pt; color: #4A5866; background: #FFFFFF; }
`;

/** Provider and setting (when set) as a small line under the service name. */
export const serviceDetailText = (r: { provider: string | null; setting: string | null }) =>
  [r.provider, r.setting].filter(Boolean).join(', ');

function serviceDetail(r: ReportData['rows'][number]): string {
  const detail = serviceDetailText(r);
  return detail ? `<div class="small muted">${text(detail)}</div>` : '';
}

function summaryTable(data: ReportData): string {
  if (data.rows.length === 0) {
    return `<p class="muted">${data.hasServices ? 'No services have entries in this range.' : 'No services are set up.'}</p>`;
  }
  const body = data.rows
    .map(
      (r) => `<tr>
<td>${text(r.serviceName)}${serviceDetail(r)}</td>
<td class="num">${formatMinutes(r.promisedMinutes)} min</td>
<td class="num">${formatMinutes(r.deliveredMinutes)} min (${r.deliveredCount})</td>
<td class="num">${formatMinutes(r.partialMinutes)} min (${r.partialCount})</td>
<td class="num">${r.missedCount}</td>
</tr>`,
    )
    .join('\n');
  return `<table class="data">
<colgroup><col style="width:28%"><col style="width:18%"><col style="width:18%"><col style="width:18%"><col style="width:18%"></colgroup>
<thead><tr><th>Service</th><th class="num">Minutes promised</th><th class="num">Logged as delivered (sessions)</th><th class="num">Logged as partial (sessions)</th><th class="num">Sessions not logged as delivered</th></tr></thead>
<tbody>
${body}
</tbody>
</table>`;
}

function entryRow(e: ReportEntry, input: ReportHtmlInput): string {
  const photo = input.photos?.[e.key];
  const img =
    photo && SAFE_DATA_URI.test(photo)
      ? `<img class="entry-photo" alt="Attached photo" src="${photo}">`
      : input.photos && e.photoPath
        ? '<div class="muted">Photo attached (not shown)</div>'
        : '';
  const note = e.note ? `<div class="note">${text(e.note)}</div>` : '';
  if (e.kind === 'session') {
    const minutes = e.status === 'missed' ? '' : `${formatMinutes(e.minutes)} min`;
    return `<tr>
<td class="date">${escapeHtml(formatYmd(e.date))}</td>
<td>Session: ${text(e.serviceName)}</td>
<td>${STATUS_LABEL[e.status]}${minutes ? `, ${minutes}` : ''}${note}${img}</td>
</tr>`;
  }
  const person = e.person ? `, ${text(e.person)}` : '';
  return `<tr>
<td class="date">${escapeHtml(formatYmd(e.date))}</td>
<td>Contact: ${escapeHtml(e.typeLabel)}${person}</td>
<td>${note}${img}</td>
</tr>`;
}

function timelineSection(input: ReportHtmlInput): string {
  const { data } = input;
  if (data.entries.length === 0) {
    return '<p class="muted">No sessions or contacts were logged in this date range.</p>';
  }
  return `<table class="data">
<colgroup><col style="width:16%"><col style="width:32%"><col style="width:52%"></colgroup>
<thead><tr><th>Date</th><th>Entry</th><th>Details</th></tr></thead>
<tbody>
${data.entries.map((e) => entryRow(e, input)).join('\n')}
</tbody>
</table>`;
}

/** Complete HTML document for expo-print. All user-entered text is HTML-escaped. */
export function buildReportHtml(input: ReportHtmlInput): string {
  const { data, generatedOn } = input;
  const omitted = input.photosOmitted ?? 0;
  const notes: string[] = [];
  if (data.invalidCount > 0) notes.push(invalidNote(data.invalidCount));
  if (omitted > 0) {
    notes.push(
      `${omitted} ${omitted === 1 ? 'photo was' : 'photos were'} not included in this file.`,
    );
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>IEP services report</title>
<style>${CSS(input.atPageMargin ?? false)}</style>
</head>
<body>
<div class="footer">${escapeHtml(footerText(generatedOn))}</div>
<table class="frame">
<thead><tr><td><div class="running-head">${escapeHtml(footerText(generatedOn))}</div></td></tr></thead>
<tbody><tr><td>
<h1>IEP services report</h1>
<table class="facts">
<tr><td class="muted">Child</td><td>${text(data.childName)}</td></tr>
<tr><td class="muted">IEP dates</td><td>${escapeHtml(formatYmd(data.iepStartDate))} to ${escapeHtml(formatYmd(data.iepEndDate))}</td></tr>
<tr><td class="muted">Report range</td><td>${escapeHtml(formatYmd(data.range.start))} to ${escapeHtml(formatYmd(data.range.end))}</td></tr>
<tr><td class="muted">Generated on</td><td>${escapeHtml(formatYmd(generatedOn))}</td></tr>
</table>
<p style="margin-top:8pt"><strong>${escapeHtml(NOT_LEGAL_ADVICE_LINE)}</strong></p>
<p class="muted">${escapeHtml(NOT_LEGAL_ADVICE_BODY)} Minutes are entered by a parent.</p>
${notes.map((n) => `<p class="muted">${escapeHtml(n)}</p>`).join('\n')}

<h2>Minutes promised and logged</h2>
${summaryTable(data)}

<h2>Dated sessions and contacts</h2>
${timelineSection(input)}
<p class="muted closing">${escapeHtml(footerText(generatedOn))}</p>
</td></tr></tbody>
<tfoot><tr><td><div class="footer-spacer"></div></td></tr></tfoot>
</table>
</body>
</html>
`;
}
