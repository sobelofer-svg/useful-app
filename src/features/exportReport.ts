import { Directory, File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import type { ReportData } from './reportData';
import { PAGE_MARGIN_PX, buildReportHtml } from './reportPdf';
import { loadReportPhotos } from './reportPhotos';

export const reportFileName = (generatedOn: string) => `IEP-report-${generatedOn}.pdf`;

/** US Letter at 72 points per inch, the expo-print default. */
const PAGE = { width: 612, height: 792 };

/** Removes earlier exports from the cache; the files hold child data and are not needed again. */
export function clearOldReports() {
  try {
    const dir = new Directory(Paths.cache);
    for (const item of dir.list()) {
      if (item instanceof File && /^IEP-report-.*\.pdf$/.test(item.name)) item.delete();
    }
  } catch {
    // Best effort.
  }
}

export type ExportResult = { photosOmitted: number };

/**
 * Builds the PDF, names it `IEP-report-YYYY-MM-DD.pdf` and opens the share sheet.
 * Throws if printing or sharing is unavailable; the caller shows a neutral error message.
 */
export async function exportReportPdf(
  data: ReportData,
  options: { includePhotos: boolean; generatedOn: string },
): Promise<ExportResult> {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available');

  const loaded = options.includePhotos
    ? await loadReportPhotos(data.entries)
    : { photos: undefined, omitted: 0 };
  const isAndroid = Platform.OS === 'android';
  const html = buildReportHtml({
    data,
    generatedOn: options.generatedOn,
    photos: loaded.photos,
    photosOmitted: loaded.omitted,
    atPageMargin: isAndroid,
  });

  const printed = await Print.printToFileAsync({
    html,
    ...PAGE,
    // iOS only; on Android the margin comes from the HTML `@page` rule.
    margins: {
      top: PAGE_MARGIN_PX,
      right: PAGE_MARGIN_PX,
      bottom: PAGE_MARGIN_PX,
      left: PAGE_MARGIN_PX,
    },
  });

  clearOldReports();
  const target = new File(Paths.cache, reportFileName(options.generatedOn));
  const source = new File(printed.uri);
  try {
    if (target.exists) target.delete();
    source.move(target);
  } catch (error) {
    // Do not leave a copy of the child's report behind in the print cache.
    try {
      if (source.exists) source.delete();
    } catch {
      // Best effort.
    }
    throw error;
  }

  try {
    await Sharing.shareAsync(target.uri, {
      mimeType: 'application/pdf',
      UTI: 'com.adobe.pdf',
      dialogTitle: 'IEP services report',
    });
  } catch (error) {
    // Sharing failed: do not leave the report behind. After a successful share the file is
    // kept (Android receivers may read it later) and removed by the next export or app start.
    try {
      if (target.exists) target.delete();
    } catch {
      // Best effort.
    }
    throw error;
  }
  return { photosOmitted: loaded.omitted };
}
