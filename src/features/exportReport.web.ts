import type { ReportData } from './reportData';
import { buildPrintDocument, printTitle } from './printDocument';
import { buildPrepSheetHtml } from './prepSheet';
import { buildReportHtml } from './reportPdf';
import { loadReportPhotos } from './reportPhotos';

export const reportFileName = (generatedOn: string) => `IEP-report-${generatedOn}.pdf`;
export const prepSheetFileName = (generatedOn: string) => `IEP-meeting-prep-${generatedOn}.pdf`;

const FRAME_ATTR = 'data-print-frame';

/** Clean-up of the print still waiting for `afterprint` (restores the page title, stops its timer). */
let finishPending: (() => void) | null = null;

/** Removes a print frame left by an earlier export; it holds the child's report. */
export function clearOldReports() {
  finishPending?.();
  try {
    document.querySelectorAll(`iframe[${FRAME_ATTR}]`).forEach((f) => f.remove());
  } catch {
    // Best effort.
  }
}

export type ExportResult = { photosOmitted: number };

/** Opens the browser's print dialog for the report; the user chooses "Save as PDF". */
export async function exportReportPdf(
  data: ReportData,
  options: { includePhotos: boolean; generatedOn: string },
): Promise<ExportResult> {
  const loaded = options.includePhotos
    ? await loadReportPhotos(data.entries)
    : { photos: undefined, omitted: 0 };
  const html = buildReportHtml({
    data,
    generatedOn: options.generatedOn,
    photos: loaded.photos,
    photosOmitted: loaded.omitted,
    atPageMargin: true,
  });
  await printHtml(html, printTitle(reportFileName(options.generatedOn)));
  return { photosOmitted: loaded.omitted };
}

/** Same flow for the one-page meeting prep sheet. Photos are never included. */
export async function exportPrepSheetPdf(
  data: ReportData,
  options: { generatedOn: string },
): Promise<void> {
  const html = buildPrepSheetHtml({ data, generatedOn: options.generatedOn, atPageMargin: true });
  await printHtml(html, printTitle(prepSheetFileName(options.generatedOn)));
}

/** Loads the document into a hidden same-origin iframe and prints it. */
async function printHtml(html: string, title: string): Promise<void> {
  clearOldReports();
  const frame = document.createElement('iframe');
  frame.setAttribute(FRAME_ATTR, 'true');
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.style.cssText =
    'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
  const loaded = new Promise<void>((resolve, reject) => {
    frame.onload = () => resolve();
    frame.onerror = () => reject(new Error('Print frame failed to load'));
  });
  frame.srcdoc = buildPrintDocument(html, title);
  document.body.appendChild(frame);
  try {
    await loaded;
  } catch (e) {
    frame.remove();
    throw e;
  }

  const win = frame.contentWindow;
  if (!win) {
    frame.remove();
    throw new Error('Print frame unavailable');
  }
  // Chromium names the PDF after the top page's title when printing a frame, so set both.
  const pageTitle = document.title;
  document.title = title;
  let finished = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const finish = () => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    if (finishPending === finish) finishPending = null;
    document.title = pageTitle;
    frame.remove(); // the report holds child data; do not keep it in the page
  };
  finishPending = finish;
  win.addEventListener('afterprint', finish);
  // Safari returns from print() at once; keep the frame until it reports afterprint, with a cap.
  timer = setTimeout(finish, 10 * 60 * 1000);
  try {
    win.focus();
    win.print();
  } catch (e) {
    finish();
    throw e;
  }
}
