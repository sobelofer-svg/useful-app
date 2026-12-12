import { NOT_LEGAL_ADVICE_BODY } from '@/components/NotLegalAdvice';
import { formatMinutes, formatYmd } from '@/lib/dates';
import { roundMinutes } from '@/lib/minutes';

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
export const PREP_MAX_NOTES = 3;
export const PREP_NOTE_CHARS = 75;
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
    ? `<p class="more">${n} earlier ${what} not shown here. The full report lists every entry.</p>`
    : '';

/** Soft card color and its strong accent, cycled across services. */
const PALETTE = [
  { soft: '#E6F6F3', strong: '#0F766E' },
  { soft: '#FFF0E6', strong: '#EA7A3B' },
  { soft: '#F1ECFE', strong: '#7C5CDB' },
  { soft: '#E6F3FC', strong: '#2B88C8' },
  { soft: '#FFF7DB', strong: '#C8920E' },
];

/** Small line icons (24px grid) used inside the section circles. */
const ICON = {
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  calendar:
    '<rect x="4" y="5.5" width="16" height="14" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  note: '<path d="M5 5.5h14v10H10l-4 3.5v-3.5H5z"/>',
  question:
    '<circle cx="12" cy="12" r="8.5"/><path d="M9.8 9.6a2.3 2.3 0 114 1.6c-.9.8-1.8 1.2-1.8 2.4"/><circle cx="12" cy="16.6" r=".6"/>',
  heart:
    '<path d="M12 19s-7-4.4-7-9.3A3.8 3.8 0 0112 7.6a3.8 3.8 0 017 2.1C19 14.6 12 19 12 19z"/>',
};
const icon = (name: keyof typeof ICON) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON[name]}</svg>`;

const CSS = (atPageMargin: boolean) => `
${atPageMargin ? `@page { margin: ${PAGE_MARGIN_PX}px; }` : '@page { margin: 0; }'}
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html, body { margin: 0; padding: 0; }
body { font-family: -apple-system, Roboto, Helvetica, Arial, sans-serif; font-size: 9.5pt; line-height: 1.32; color: #1F2A29; }
p { margin: 0; }
svg { width: 100%; height: 100%; display: block; }
.band { position: relative; overflow: hidden; border-radius: 16pt; padding: 11pt 16pt 10pt; color: #FFFFFF;
  background: linear-gradient(120deg, #0F766E 0%, #14958A 60%, #2AB3A3 100%); }
.bubble { position: absolute; border-radius: 50%; }
.b1 { width: 110pt; height: 110pt; right: -30pt; top: -48pt; background: rgba(255,255,255,0.14); }
.b2 { width: 46pt; height: 46pt; right: 92pt; bottom: -20pt; background: #FFFFFF; opacity: 0.16; }
.b3 { width: 18pt; height: 18pt; right: 70pt; top: 14pt; background: #FDE68A; opacity: 0.8; }
.title { display: flex; align-items: center; gap: 9pt; }
.logo { width: 30pt; height: 30pt; border-radius: 50%; background: rgba(255,255,255,0.22); padding: 6pt; color: #FFFFFF; flex: none; }
.eyebrow { font-size: 7.5pt; font-weight: 700; letter-spacing: 1.4pt; color: #CCFBF1; }
h1 { font-size: 20pt; line-height: 1.05; margin: 0; letter-spacing: -0.3pt; }
.meta { display: flex; flex-wrap: wrap; gap: 5pt; margin-top: 7pt; }
.pill { background: rgba(255,255,255,0.18); border-radius: 20pt; padding: 3pt 8pt; font-size: 8pt; }
.pill b { font-weight: 600; color: #CCFBF1; margin-right: 3pt; }
.pill.fill { min-width: 110pt; }
.nla-top { margin: 5pt 0 0; padding: 4pt 10pt; border-radius: 20pt; background: #F3F6F5; font-size: 8.3pt; color: #4F5D5B; }
.nla-top strong { color: #1F2A29; }
.card { border-radius: 14pt; padding: 7pt 11pt 7pt; margin-top: 5pt; break-inside: avoid; page-break-inside: avoid; }
.head { display: flex; align-items: center; gap: 8pt; margin-bottom: 5pt; }
.circle { width: 24pt; height: 24pt; border-radius: 50%; padding: 4.5pt; color: #FFFFFF; flex: none; }
h2 { font-size: 11.5pt; margin: 0; }
.mint { background: #EEF8F6; } .mint .circle { background: #0F766E; } .mint h2 { color: #0B5E58; }
.peach { background: #FFF3EA; } .peach .circle { background: #EA7A3B; } .peach h2 { color: #B4521C; }
.lilac { background: #F4F0FE; } .lilac .circle { background: #7C5CDB; } .lilac h2 { color: #5B3FB8; }
.sky { background: #EAF5FD; } .sky .circle { background: #2B88C8; } .sky h2 { color: #1D6697; }
.muted { color: #5B6866; }
.more { font-size: 8pt; color: #5B6866; margin-top: 4pt; }
.tiles { display: flex; flex-wrap: wrap; gap: 6pt; }
.tile { flex: 1 1 30%; min-width: 30%; display: flex; gap: 8pt; align-items: center; background: #FFFFFF; border-radius: 11pt; padding: 5pt 8pt; }
.ring { width: 42pt; height: 42pt; border-radius: 50%; flex: none; display: flex; align-items: center; justify-content: center; }
.ring .hole { width: 31pt; height: 31pt; border-radius: 50%; background: #FFFFFF; display: flex; flex-direction: column; align-items: center; justify-content: center; line-height: 1; }
.ring .hole b { font-size: 9pt; } .ring .hole span { font-size: 6pt; color: #5B6866; margin-top: 1pt; }
.tinfo { min-width: 0; font-size: 7.8pt; line-height: 1.2; color: #3D4948; }
.tname { font-size: 9.2pt; font-weight: 700; color: #1F2A29; overflow-wrap: anywhere; }
.tdetail { font-size: 7.6pt; color: #5B6866; overflow-wrap: anywhere; }
.num { font-variant-numeric: tabular-nums; }
.dots { display: flex; flex-wrap: wrap; gap: 5pt; }
.day { width: 58pt; text-align: center; }
.disc { width: 40pt; height: 40pt; margin: 0 auto 3pt; border-radius: 50%; background: #FFFFFF; border: 2pt solid #F6B48C; display: flex; flex-direction: column; align-items: center; justify-content: center; line-height: 1; }
.disc .m { font-size: 6.5pt; font-weight: 700; letter-spacing: 0.6pt; color: #EA7A3B; text-transform: uppercase; }
.disc .d { font-size: 13pt; font-weight: 800; color: #1F2A29; margin: 1pt 0; }
.disc .y { font-size: 5.8pt; color: #5B6866; }
.day .lab { font-size: 7.3pt; color: #3D4948; line-height: 1.2; overflow-wrap: anywhere; }
.note { display: flex; gap: 7pt; align-items: flex-start; background: #FFFFFF; border-radius: 10pt; padding: 3pt 9pt; margin-top: 3pt; font-size: 8.5pt; overflow-wrap: anywhere; word-break: break-word; }
.note:first-of-type { margin-top: 0; }
.bullet { width: 7pt; height: 7pt; border-radius: 50%; background: #A78BFA; flex: none; margin-top: 3.5pt; }
.when { color: #5B3FB8; font-weight: 700; }
.date { white-space: nowrap; font-variant-numeric: tabular-nums; }
.line { display: flex; align-items: flex-end; gap: 8pt; height: 18pt; }
.line .q { width: 15pt; height: 15pt; border-radius: 50%; background: #2B88C8; color: #FFFFFF; font-size: 7.5pt; font-weight: 700; display: flex; align-items: center; justify-content: center; flex: none; margin-bottom: -2pt; }
.line .rule { flex: 1; border-bottom: 1.2px dotted #8DB9D8; }
.nla { margin-top: 6pt; display: flex; justify-content: space-between; align-items: center; gap: 12pt; font-size: 7.6pt; color: #5B6866; break-inside: avoid; page-break-inside: avoid; }
.brand { display: flex; align-items: center; gap: 4pt; font-weight: 700; color: #0F766E; white-space: nowrap; }
.brand i { display: block; width: 11pt; height: 11pt; color: #EA7A3B; }
`;

/** Ring fill: logged as delivered (strong) then partial (light), out of minutes promised. */
function ringStyle(r: ReportData['rows'][number], strong: string, soft: string): string {
  // Out of the whole minutes shown next to the ring (same single rounding as ProgressRow).
  const total = Math.max(0, roundMinutes(r.promisedMinutes));
  const pct = (v: number) => (total > 0 ? Math.max(0, Math.min(100, (v / total) * 100)) : 0);
  const a = pct(r.deliveredMinutes);
  const b = Math.min(100, a + pct(r.partialMinutes));
  return `background: conic-gradient(${strong} 0 ${a.toFixed(1)}%, ${strong}66 ${a.toFixed(1)}% ${b.toFixed(1)}%, ${soft} ${b.toFixed(1)}% 100%);`;
}

function summary(data: ReportData): string {
  if (data.rows.length === 0) {
    return `<p class="muted">${data.hasServices ? 'No services have entries in this range.' : 'No services are set up.'}</p>`;
  }
  const tiles = data.rows
    .map((r, i) => {
      const c = PALETTE[i % PALETTE.length];
      const detail = serviceDetailText(r);
      return `<div class="tile">
<div class="ring" style="${ringStyle(r, c.strong, c.soft)}"><div class="hole"><b class="num">${formatMinutes(r.deliveredMinutes)}</b><span>min</span></div></div>
<div class="tinfo">
<div class="tname">${t(r.serviceName)}</div>${detail ? `<div class="tdetail">${t(detail)}</div>` : ''}
<div class="num">Promised <b>${formatMinutes(r.promisedMinutes)} min</b></div>
<div class="num">Delivered <b>${formatMinutes(r.deliveredMinutes)} min (${r.deliveredCount})</b></div>
<div class="num">Partial ${formatMinutes(r.partialMinutes)} min (${r.partialCount})</div>
<div class="num">Not logged as delivered <b>${r.missedCount}</b></div>
</div>
</div>`;
    })
    .join('\n');
  return `<div class="tiles">${tiles}</div>`;
}

export type PrepSheetHtmlInput = {
  data: ReportData;
  /** `YYYY-MM-DD` the sheet was generated. */
  generatedOn: string;
  /** Emit an `@page` margin (Android). On iOS pass margins to printToFileAsync instead. */
  atPageMargin?: boolean;
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** A round calendar badge: month, day and year from a `YYYY-MM-DD` date. */
function dayDisc(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const month = MONTHS[(m ?? 1) - 1] ?? '';
  return `<div class="disc"><span class="m">${month}</span><span class="d">${d}</span><span class="y">${y}</span></div>`;
}

/** Complete HTML document for expo-print. All user-entered text is HTML-escaped. */
export function buildPrepSheetHtml(input: PrepSheetHtmlInput): string {
  const { data, generatedOn } = input;
  const prep = buildPrepSheetData(data);

  const notDelivered =
    prep.notDelivered.length === 0
      ? '<p class="muted">None logged in this date range.</p>'
      : `<div class="dots">${prep.notDelivered
          .map(
            (i) =>
              `<div class="day" title="${t(formatYmd(i.date))}">${dayDisc(i.date)}<div class="lab">${t(i.label)}</div></div>`,
          )
          .join('')}</div>` +
        moreLine(prep.notDeliveredMore, prep.notDeliveredMore === 1 ? 'date is' : 'dates are');

  const note = (i: PrepItem) =>
    `<div class="note"><span class="bullet"></span><div><span class="when"><span class="date">${t(formatYmd(i.date))}</span> · ${t(i.label)}</span> ${t(i.text ?? '')}</div></div>`;
  const notes =
    prep.notes.length === 0
      ? '<p class="muted">No notes in this date range.</p>'
      : prep.notes.map(note).join('') +
        moreLine(prep.notesMore, prep.notesMore === 1 ? 'note is' : 'notes are');

  const lines = Array.from(
    { length: PREP_QUESTION_LINES },
    (_, i) => `<div class="line"><span class="q">${i + 1}</span><span class="rule"></span></div>`,
  ).join('');

  const section = (cls: string, ico: keyof typeof ICON, title: string, body: string) =>
    `<div class="card ${cls}"><div class="head"><span class="circle">${icon(ico)}</span><h2>${title}</h2></div>${body}</div>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>IEP meeting prep sheet</title>
<style>${CSS(input.atPageMargin ?? false)}</style>
</head>
<body>
<div class="band"><div class="bubble b1"></div><div class="bubble b2"></div><div class="bubble b3"></div>
<div class="title"><span class="logo">${icon('heart')}</span><div><div class="eyebrow">IEP MEETING</div><h1>Meeting prep sheet</h1></div></div>
<div class="meta">
<span class="pill"><b>Child</b>${t(data.childName)}</span>
<span class="pill"><b>IEP</b>${t(formatYmd(data.iepStartDate))} to ${t(formatYmd(data.iepEndDate))}</span>
<span class="pill"><b>Range</b>${t(formatYmd(data.range.start))} to ${t(formatYmd(data.range.end))}</span>
<span class="pill fill"><b>Meeting date</b></span>
</div>
</div>
<p class="nla-top"><strong>${t(NOT_LEGAL_ADVICE_LINE)}</strong> Minutes are entered by a parent.</p>
${data.invalidCount > 0 ? `<p class="more">${t(invalidNote(data.invalidCount))}</p>` : ''}

${section('mint', 'clock', 'Minutes promised and logged', summary(data))}
${section('peach', 'calendar', 'Sessions not logged as delivered', notDelivered)}
${section('lilac', 'note', 'My recent notes', notes)}
${section('sky', 'question', 'My questions for the meeting', lines)}

<div class="nla"><span>${t(footerText(generatedOn))} ${t(NOT_LEGAL_ADVICE_BODY)}</span><span class="brand"><i>${icon('heart')}</i>Minutelle</span></div>
</body>
</html>
`;
}
