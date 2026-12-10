import { NOT_LEGAL_ADVICE_BODY } from '@/components/NotLegalAdvice';
import { formatMinutes, formatYmd } from '@/lib/dates';

import { invalidNote, type ReportData } from './reportData';
import {
  NOT_LEGAL_ADVICE_LINE,
  PAGE_MARGIN_PX,
  escapeHtml,
  footerText,
  serviceDetailText,
} from './reportPdf';

/**
 * One-page IEP meeting prep sheet. Pure: no I/O. Shows only what the parent logged (promised vs.
 * logged minutes, dates of sessions not logged as delivered, the parent's own recent notes) and
 * blank lines for the parent's questions. It never derives a difference, a shortfall or advice.
 * Lists are capped so the sheet fits on one US Letter page; the full report has everything.
 */

export const PREP_MAX_NOT_DELIVERED = 8;
export const PREP_MAX_NOTES = 4;
export const PREP_NOTE_CHARS = 90;
export const PREP_QUESTION_LINES = 5;

export type PrepItem = { date: string; label: string; text?: string };

export type PrepSheetData = {
  notDelivered: PrepItem[];
  notDeliveredMore: number;
  notes: PrepItem[];
  notesMore: number;
};

/** Shortens on a word boundary and adds an ellipsis when the text is longer than `max`. */
export function clip(value: string, max: number): string {
  const flat = value.replace(/\s+/g, ' ').trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

export function buildPrepSheetData(data: ReportData): PrepSheetData {
  const missed: PrepItem[] = [];
  const noted: PrepItem[] = [];
  for (const e of data.entries) {
    if (e.kind === 'session' && e.status === 'missed') {
      missed.push({ date: e.date, label: e.serviceName });
    }
    const note = e.note?.trim();
    if (note) {
      const label =
        e.kind === 'session' ? e.serviceName : `${e.typeLabel}${e.person ? `, ${e.person}` : ''}`;
      noted.push({ date: e.date, label, text: clip(note, PREP_NOTE_CHARS) });
    }
  }
  // Entries are oldest first. Show the most recent ones, still listed oldest first.
  const recent = <T>(list: T[], max: number) => list.slice(Math.max(0, list.length - max));
  return {
    notDelivered: recent(missed, PREP_MAX_NOT_DELIVERED),
    notDeliveredMore: Math.max(0, missed.length - PREP_MAX_NOT_DELIVERED),
    notes: recent(noted, PREP_MAX_NOTES),
    notesMore: Math.max(0, noted.length - PREP_MAX_NOTES),
  };
}

const t = (value: string) => escapeHtml(value);

const moreLine = (n: number, what: string) =>
  n > 0
    ? `<p class="muted small">${n} earlier ${what} not shown here. The full report lists every entry.</p>`
    : '';

const CSS = (atPageMargin: boolean) => `
${atPageMargin ? `@page { margin: ${PAGE_MARGIN_PX}px; }` : '@page { margin: 0; }'}
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html, body { margin: 0; padding: 0; }
body { font-family: -apple-system, Roboto, Helvetica, Arial, sans-serif; font-size: 10pt; line-height: 1.35; color: #13201F; }
p { margin: 0 0 4pt; }
.muted { color: #4F5D5B; }
.small { font-size: 8.5pt; }
.band { position: relative; overflow: hidden; background: #0F766E; color: #FFFFFF; border-radius: 12pt; padding: 13pt 16pt 12pt; }
.band .ring { position: absolute; right: -38pt; top: -52pt; width: 120pt; height: 120pt; border-radius: 50%; border: 14pt solid rgba(255,255,255,0.16); }
.band .dot { position: absolute; right: 70pt; bottom: -18pt; width: 34pt; height: 34pt; border-radius: 50%; background: rgba(255,255,255,0.16); }
.eyebrow { font-size: 7.5pt; font-weight: 700; letter-spacing: 1.4pt; color: #99F6E4; margin-bottom: 2pt; }
h1 { font-size: 19pt; line-height: 1.1; margin: 0 0 6pt; letter-spacing: -0.3pt; }
.meta { display: flex; flex-wrap: wrap; gap: 4pt 14pt; font-size: 8.5pt; }
.meta b { display: block; font-size: 7pt; font-weight: 600; letter-spacing: 0.6pt; color: #CCFBF1; text-transform: uppercase; }
.nla-top { margin: 7pt 0 0; padding: 5pt 9pt; border-radius: 7pt; background: #E0F2EF; font-size: 8.5pt; }
h2 { display: flex; align-items: center; gap: 6pt; font-size: 11pt; margin: 9pt 0 4pt; color: #0F766E; }
h2 .n { display: inline-block; width: 15pt; height: 15pt; line-height: 15pt; border-radius: 50%; background: #0F766E; color: #FFFFFF; font-size: 8pt; text-align: center; }
table.data { width: 100%; table-layout: fixed; border-collapse: separate; border-spacing: 0; border: 1px solid #D5E3E0; border-radius: 8pt; overflow: hidden; }
table.data th, table.data td { padding: 4pt 6pt; text-align: left; vertical-align: top; font-size: 8.8pt; overflow-wrap: anywhere; word-break: break-word; border-bottom: 1px solid #E2ECEA; }
table.data tr:last-child td { border-bottom: 0; }
table.data th { background: #E0F2EF; color: #0B5E58; font-size: 7.8pt; font-weight: 700; }
table.data tbody tr:nth-child(even) td { background: #F6FAF9; }
table.data td.name { font-weight: 600; }
table.data td.name .detail { font-weight: 400; color: #4F5D5B; }
table.data .num { text-align: right; font-variant-numeric: tabular-nums; }
.chips { display: flex; flex-wrap: wrap; gap: 4pt; }
.chip { display: inline-block; padding: 2.5pt 8pt; border-radius: 20pt; background: #F1F5F4; border: 1px solid #D5E3E0; font-size: 8.5pt; }
.chip b { color: #0B5E58; font-weight: 700; }
.note { border-left: 3pt solid #5EEAD4; background: #F6FAF9; border-radius: 0 6pt 6pt 0; padding: 3pt 8pt; margin: 0 0 3pt; font-size: 8.8pt; overflow-wrap: anywhere; word-break: break-word; }
.note .when { color: #0B5E58; font-weight: 700; }
.date { white-space: nowrap; font-variant-numeric: tabular-nums; }
.qbox { border: 1.5px dashed #5EEAD4; border-radius: 10pt; padding: 4pt 12pt 8pt; }
.line { display: flex; align-items: flex-end; gap: 7pt; height: 19pt; border-bottom: 1px solid #C5D3D0; }
.line span { color: #5EEAD4; font-size: 8pt; font-weight: 700; padding-bottom: 2pt; }
.nla { margin-top: 9pt; display: flex; justify-content: space-between; gap: 12pt; font-size: 7.8pt; color: #4F5D5B; break-inside: avoid; page-break-inside: avoid; }
.brand { font-weight: 700; color: #0F766E; white-space: nowrap; }
`;

function summary(data: ReportData): string {
  if (data.rows.length === 0) {
    return `<p class="muted">${data.hasServices ? 'No services have entries in this range.' : 'No services are set up.'}</p>`;
  }
  const rows = data.rows
    .map((r) => {
      const detail = serviceDetailText(r);
      return `<tr>
<td class="name">${t(r.serviceName)}${detail ? `<span class="detail"> · ${t(detail)}</span>` : ''}</td>
<td class="num">${formatMinutes(r.promisedMinutes)} min</td>
<td class="num">${formatMinutes(r.deliveredMinutes)} min (${r.deliveredCount})</td>
<td class="num">${formatMinutes(r.partialMinutes)} min (${r.partialCount})</td>
<td class="num">${r.missedCount}</td>
</tr>`;
    })
    .join('\n');
  return `<table class="data">
<colgroup><col style="width:32%"><col style="width:17%"><col style="width:17%"><col style="width:17%"><col style="width:17%"></colgroup>
<thead><tr><th>Service</th><th class="num">Minutes promised</th><th class="num">Logged as delivered (sessions)</th><th class="num">Logged as partial (sessions)</th><th class="num">Sessions not logged as delivered</th></tr></thead>
<tbody>
${rows}
</tbody>
</table>`;
}

export type PrepSheetHtmlInput = {
  data: ReportData;
  /** `YYYY-MM-DD` the sheet was generated. */
  generatedOn: string;
  /** Emit an `@page` margin (Android). On iOS pass margins to printToFileAsync instead. */
  atPageMargin?: boolean;
};

/** Complete HTML document for expo-print. All user-entered text is HTML-escaped. */
export function buildPrepSheetHtml(input: PrepSheetHtmlInput): string {
  const { data, generatedOn } = input;
  const prep = buildPrepSheetData(data);

  const chip = (i: PrepItem) =>
    `<span class="chip"><b class="date">${t(formatYmd(i.date))}</b> ${t(i.label)}</span>`;
  const notDelivered =
    prep.notDelivered.length === 0
      ? '<p class="muted">None logged in this date range.</p>'
      : `<div class="chips">${prep.notDelivered.map(chip).join('')}</div>` +
        moreLine(prep.notDeliveredMore, prep.notDeliveredMore === 1 ? 'date is' : 'dates are');

  const note = (i: PrepItem) =>
    `<div class="note"><span class="when"><span class="date">${t(formatYmd(i.date))}</span> · ${t(i.label)}</span> ${t(i.text ?? '')}</div>`;
  const notes =
    prep.notes.length === 0
      ? '<p class="muted">No notes in this date range.</p>'
      : prep.notes.map(note).join('') +
        moreLine(prep.notesMore, prep.notesMore === 1 ? 'note is' : 'notes are');

  const lines = Array.from(
    { length: PREP_QUESTION_LINES },
    (_, i) => `<div class="line"><span>${i + 1}</span></div>`,
  ).join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>IEP meeting prep sheet</title>
<style>${CSS(input.atPageMargin ?? false)}</style>
</head>
<body>
<div class="band"><div class="ring"></div><div class="dot"></div>
<div class="eyebrow">IEP MEETING</div>
<h1>Meeting prep sheet</h1>
<div class="meta">
<div><b>Child</b>${t(data.childName)}</div>
<div><b>IEP dates</b>${t(formatYmd(data.iepStartDate))} to ${t(formatYmd(data.iepEndDate))}</div>
<div><b>Date range</b>${t(formatYmd(data.range.start))} to ${t(formatYmd(data.range.end))}</div>
</div>
</div>
<p class="nla-top"><strong>${t(NOT_LEGAL_ADVICE_LINE)}</strong> <span class="muted">Minutes are entered by a parent.</span></p>
${data.invalidCount > 0 ? `<p class="muted small">${t(invalidNote(data.invalidCount))}</p>` : ''}

<h2><span class="n">1</span>Minutes promised and logged</h2>
${summary(data)}

<h2><span class="n">2</span>Sessions not logged as delivered</h2>
${notDelivered}

<h2><span class="n">3</span>My recent notes</h2>
${notes}

<h2><span class="n">4</span>My questions for the meeting</h2>
<div class="qbox">${lines}</div>

<div class="nla"><span>${t(footerText(generatedOn))} ${t(NOT_LEGAL_ADVICE_BODY)}</span><span class="brand">Minutelle</span></div>
</body>
</html>
`;
}
