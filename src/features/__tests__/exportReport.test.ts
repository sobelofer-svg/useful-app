import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { clearOldReports, exportPrepSheetPdf, exportReportPdf } from '../exportReport';
import type { ReportData } from '../reportData';

const mockFs: { files: Set<string>; failMove: boolean } = { files: new Set(), failMove: false };

jest.mock('expo-file-system', () => {
  const join = (...parts: unknown[]) =>
    parts.map((p) => (typeof p === 'string' ? p : (p as { uri: string }).uri)).join('/');
  class File {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = join(...parts);
    }
    get name() {
      return this.uri.split('/').pop() ?? '';
    }
    get exists() {
      return mockFs.files.has(this.uri);
    }
    delete() {
      mockFs.files.delete(this.uri);
    }
    // Async like expo-file-system 58.
    async move(to: File) {
      await Promise.resolve();
      if (mockFs.failMove) throw new Error('move failed');
      mockFs.files.delete(this.uri);
      mockFs.files.add(to.uri);
      this.uri = to.uri;
    }
  }
  class Directory {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = join(...parts);
    }
    list() {
      return [...mockFs.files]
        .filter((u) => u.startsWith(`${this.uri}/`) && !u.slice(this.uri.length + 1).includes('/'))
        .map((u) => new File(u));
    }
  }
  return { File, Directory, Paths: { cache: { uri: 'cache' }, document: { uri: 'doc' } } };
});
jest.mock('expo-print', () => ({ printToFileAsync: jest.fn() }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));

const data: ReportData = {
  childName: 'Sam',
  iepStartDate: '2026-09-01',
  iepEndDate: '2027-08-31',
  range: { start: '2026-12-01', end: '2026-12-31' },
  rows: [],
  hasServices: false,
  entries: [],
  invalidCount: 0,
};
const opts = { includePhotos: false, generatedOn: '2026-12-09' };

beforeEach(() => {
  jest.clearAllMocks();
  mockFs.files = new Set(['cache/IEP-report-2026-11-01.pdf', 'cache/other.txt']);
  mockFs.failMove = false;
  jest.mocked(Sharing.isAvailableAsync).mockResolvedValue(true);
  jest.mocked(Sharing.shareAsync).mockResolvedValue(undefined);
  jest.mocked(Print.printToFileAsync).mockImplementation(async () => {
    mockFs.files.add('cache/Print/tmp.pdf');
    return { uri: 'cache/Print/tmp.pdf', numberOfPages: 1 };
  });
});

it('fails before printing when sharing is unavailable', async () => {
  jest.mocked(Sharing.isAvailableAsync).mockResolvedValue(false);
  await expect(exportReportPdf(data, opts)).rejects.toThrow('Sharing is not available');
  expect(Print.printToFileAsync).not.toHaveBeenCalled();
});

it('renames the file, removes old exports and opens the share sheet', async () => {
  await exportReportPdf(data, opts);
  expect([...mockFs.files].sort()).toEqual(['cache/IEP-report-2026-12-09.pdf', 'cache/other.txt']);
  expect(Sharing.shareAsync).toHaveBeenCalledWith(
    'cache/IEP-report-2026-12-09.pdf',
    expect.objectContaining({ mimeType: 'application/pdf', UTI: 'com.adobe.pdf' }),
  );
});

it('deletes the printed temp file when it cannot be moved', async () => {
  mockFs.failMove = true;
  await expect(exportReportPdf(data, opts)).rejects.toThrow('move failed');
  expect(mockFs.files.has('cache/Print/tmp.pdf')).toBe(false);
  expect(Sharing.shareAsync).not.toHaveBeenCalled();
});

it('uses an @page margin only on Android', async () => {
  const original = Platform.OS;
  try {
    Object.defineProperty(Platform, 'OS', { get: () => 'android', configurable: true });
    await exportReportPdf(data, opts);
    expect(jest.mocked(Print.printToFileAsync).mock.calls.at(-1)?.[0]?.html).toContain(
      '@page { margin: 40px; }',
    );
    Object.defineProperty(Platform, 'OS', { get: () => 'ios', configurable: true });
    await exportReportPdf(data, opts);
    expect(jest.mocked(Print.printToFileAsync).mock.calls.at(-1)?.[0]?.html).toContain(
      '@page { margin: 0; }',
    );
  } finally {
    Object.defineProperty(Platform, 'OS', { get: () => original, configurable: true });
  }
});

it('deletes the report when the share sheet fails', async () => {
  jest.mocked(Sharing.shareAsync).mockRejectedValue(new Error('share failed'));
  await expect(exportReportPdf(data, opts)).rejects.toThrow('share failed');
  expect(mockFs.files.has('cache/IEP-report-2026-12-09.pdf')).toBe(false);
});

it('keeps the report after a successful share', async () => {
  await exportReportPdf(data, opts);
  expect(mockFs.files.has('cache/IEP-report-2026-12-09.pdf')).toBe(true);
});

it('clears old reports on app start', () => {
  clearOldReports();
  expect([...mockFs.files]).toEqual(['cache/other.txt']);
});

describe('exportPrepSheetPdf', () => {
  it('prints the one-page sheet with a dated name and shares it', async () => {
    await exportPrepSheetPdf(data, { generatedOn: '2026-12-09' });
    const html = jest.mocked(Print.printToFileAsync).mock.calls[0][0]!.html!;
    expect(html).toContain('IEP meeting prep sheet');
    expect(Sharing.shareAsync).toHaveBeenCalledWith(
      'cache/IEP-meeting-prep-2026-12-09.pdf',
      expect.objectContaining({
        mimeType: 'application/pdf',
        dialogTitle: 'IEP meeting prep sheet',
      }),
    );
    // Older exports of either kind are cleared.
    expect(mockFs.files.has('cache/IEP-report-2026-11-01.pdf')).toBe(false);
  });

  it('fails before printing when sharing is unavailable', async () => {
    jest.mocked(Sharing.isAvailableAsync).mockResolvedValue(false);
    await expect(exportPrepSheetPdf(data, { generatedOn: '2026-12-09' })).rejects.toThrow(
      'Sharing is not available',
    );
    expect(Print.printToFileAsync).not.toHaveBeenCalled();
  });
});
