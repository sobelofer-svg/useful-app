import { escapeHtml } from './reportPdf';

/**
 * Prepares report HTML for the browser's print dialog: sets the document title, which browsers use
 * as the suggested PDF file name (for example `IEP-report-2026-03-14`). Pure; the page margin and
 * the "Not legal advice" footer come from the HTML builders (`atPageMargin: true`).
 */
export function buildPrintDocument(html: string, title: string): string {
  const tag = `<title>${escapeHtml(title)}</title>`;
  if (/<title>[\s\S]*?<\/title>/.test(html)) {
    return html.replace(/<title>[\s\S]*?<\/title>/, () => tag);
  }
  return html.replace(/<head>/, () => `<head>\n${tag}`);
}

/** The file name without its `.pdf` extension, used as the print title. */
export const printTitle = (fileName: string) => fileName.replace(/\.pdf$/i, '');
