import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, Platform, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { NotLegalAdvice } from '@/components/NotLegalAdvice';
import { Button } from '@/components/ui/Button';
import { ChoiceChips } from '@/components/ui/ChoiceChips';
import { DateField } from '@/components/ui/DateField';
import { EmptyState } from '@/components/ui/EmptyState';
import { useRepos } from '@/db/RepoContext';
import type { Child, Contact, Service, Session } from '@/db/schema';
import { useEntitlements } from '@/features/entitlementsContext';
import { canExportPdf, planKnown } from '@/features/entitlements';
import { exportPrepSheetPdf, exportReportPdf } from '@/features/exportReport';
import { serviceDetailText } from '@/features/reportPdf';
import {
  IEP_NOT_STARTED_MESSAGE,
  RANGE_OPTIONS,
  buildReportData,
  invalidNote,
  resolveRange,
  type RangeChoice,
  type ReportData,
  type ReportRow,
} from '@/features/reportData';
import { formatMinutes, formatYmd, todayYmd } from '@/lib/dates';
import { platformFeatures } from '@/lib/platformFeatures';
import { thisMonthRange, type DateRange } from '@/lib/minutes';
import { useSaveGuard } from '@/lib/useSaveGuard';
import { useRefreshOnFocus } from '@/lib/useRefreshOnFocus';
import { elevation, radii, spacing, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Loaded = { child: Child; services: Service[]; sessions: Session[]; contacts: Contact[] };

/** Never throws: a damaged record must not crash the screen. Returns null when the range is not usable. */
function safeBuild(
  loaded: Loaded,
  choice: RangeChoice,
  today: string,
  custom: DateRange,
): ReportData | null {
  try {
    const resolution = resolveRange(choice, loaded.child, today, custom);
    return resolution.status === 'ok'
      ? buildReportData({ ...loaded, range: resolution.range })
      : null;
  } catch {
    return null;
  }
}

export function ReportScreen({ onUpgrade }: { onUpgrade?: () => void } = {}) {
  const repos = useRepos();
  const ent = useEntitlements();
  const { isPro } = ent;
  const planPending = !planKnown(ent);
  const { c, scheme } = useTheme();
  const [loaded, setLoaded] = useState<Loaded | null | undefined>(undefined);
  const [today, setToday] = useState(todayYmd());
  const [choice, setChoice] = useState<RangeChoice>('this_month');
  const [custom, setCustom] = useState(() => thisMonthRange(todayYmd()));
  const [includePhotos, setIncludePhotos] = useState(false);
  const exportGuard = useSaveGuard();
  const exporting = exportGuard.saving;
  const [exportingKind, setExporting] = useState<'report' | 'prep'>('report');
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportNote, setExportNote] = useState<string | null>(null);

  const load = useCallback(() => {
    setToday(todayYmd());
    const child = repos.child.list()[0];
    if (!child) return setLoaded(null);
    setLoaded({
      child,
      services: repos.service.listByChild(child.id, { includeArchived: true }),
      sessions: repos.session.listByChild(child.id),
      contacts: repos.contact.listByChild(child.id),
    });
  }, [repos]);
  useRefreshOnFocus(load);

  // The app can stay open across midnight: preset ranges follow the current date.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setToday(todayYmd());
    });
    return () => sub.remove();
  }, []);

  const resolution = useMemo(
    () => (loaded ? resolveRange(choice, loaded.child, today, custom) : null),
    [loaded, choice, today, custom],
  );
  const data = useMemo(
    () => (loaded ? safeBuild(loaded, choice, today, custom) : null),
    [loaded, choice, today, custom],
  );
  const exportAllowed = canExportPdf(isPro);

  /** Shared flow for both PDFs: plan check, fresh data for today's date, neutral error text. */
  const runExport = async (kind: 'report' | 'prep') => {
    if (!loaded || planPending) return;
    // The paid plan is needed for PDFs; point to it instead of failing silently.
    if (!exportAllowed) return onUpgrade?.();
    if (!exportGuard.begin()) return;
    setExporting(kind);
    setExportError(null);
    setExportNote(null);
    try {
      // Read the clock now: `today` is only refreshed on focus/foreground and can be a day old.
      const now = todayYmd();
      setToday(now);
      const fresh = safeBuild(loaded, choice, now, custom);
      if (!fresh) throw new Error('Report could not be built');
      if (kind === 'prep') {
        await exportPrepSheetPdf(fresh, { generatedOn: now });
        return;
      }
      const { photosOmitted } = await exportReportPdf(fresh, {
        includePhotos,
        generatedOn: now,
      });
      if (photosOmitted > 0) {
        setExportNote(
          `${photosOmitted} ${photosOmitted === 1 ? 'photo was' : 'photos were'} not included in the file.`,
        );
      }
    } catch {
      setExportError('The PDF could not be created or shared. Please try again.');
    } finally {
      exportGuard.release();
    }
  };

  if (loaded === undefined)
    return <View style={[styles.flex, { backgroundColor: c.background }]} />;

  const hasContent = !!data && (data.rows.length > 0 || data.entries.length > 0);
  const canExport = hasContent && !exporting && !planPending;

  return (
    <ScrollView
      style={[styles.flex, { backgroundColor: c.background }]}
      contentContainerStyle={styles.content}
    >
      <NotLegalAdvice />

      {loaded === null ? (
        <EmptyState icon="document-text-outline" body="Add a child and services to see a report." />
      ) : (
        <>
          <ChoiceChips
            label="Date range"
            options={RANGE_OPTIONS}
            value={choice}
            onChange={setChoice}
          />

          {choice === 'custom' ? (
            <View style={styles.gap}>
              <DateField
                label="Start date"
                value={custom.start}
                onChange={(start) => setCustom((r) => ({ ...r, start }))}
                testID="custom-start"
              />
              <DateField
                label="End date"
                value={custom.end}
                onChange={(end) => setCustom((r) => ({ ...r, end }))}
                testID="custom-end"
                error={resolution?.status === 'invalid' ? resolution.error : undefined}
              />
            </View>
          ) : null}

          {resolution?.status === 'iep_not_started' ? (
            <Text style={[styles.body, { color: c.textSecondary }]}>
              {IEP_NOT_STARTED_MESSAGE} IEP to date is available from{' '}
              {formatYmd(loaded.child.iepStartDate)}.
            </Text>
          ) : null}

          {data ? (
            <>
              <Text style={[styles.range, { color: c.textSecondary }]}>
                {formatYmd(data.range.start)} to {formatYmd(data.range.end)}
              </Text>
              {data.invalidCount > 0 ? (
                <Text style={[styles.body, { color: c.textSecondary }]}>
                  {invalidNote(data.invalidCount)}
                </Text>
              ) : null}
              {data.rows.length === 0 ? (
                <EmptyState
                  icon="document-text-outline"
                  body={
                    data.hasServices
                      ? 'No services have entries in this range.'
                      : 'No services are set up yet.'
                  }
                />
              ) : (
                data.rows.map((row) => (
                  <ServiceSummaryCard key={row.serviceId} row={row} dark={scheme === 'dark'} />
                ))
              )}
            </>
          ) : null}

          <View style={styles.toggleRow}>
            <Text style={[styles.toggleLabel, { color: c.text }]}>Include photos</Text>
            <Switch
              accessibilityLabel="Include photos"
              value={includePhotos}
              onValueChange={setIncludePhotos}
              trackColor={{ true: c.primary, false: c.inputBorder }}
              testID="include-photos"
            />
          </View>
          {exportError ? (
            <Text
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              accessibilityLabel={`Error: ${exportError}`}
              style={[styles.body, { color: c.error }]}
            >
              {'ⓘ '}
              {exportError}
            </Text>
          ) : null}
          {exportNote ? (
            <Text style={[styles.body, { color: c.textSecondary }]}>{exportNote}</Text>
          ) : null}
          <Button
            label="Export PDF"
            onPress={() => runExport('report')}
            disabled={!canExport}
            loading={exporting && exportingKind === 'report'}
            testID="export-pdf"
          />
          <Button
            label="Meeting prep sheet (1 page)"
            variant="secondary"
            onPress={() => runExport('prep')}
            disabled={!canExport}
            loading={exporting && exportingKind === 'prep'}
            testID="export-prep"
          />
          {platformFeatures(Platform.OS).isWeb ? (
            <Text style={[styles.foot, { color: c.textSecondary }]} testID="print-hint">
              {
                'To save the file, choose "Save as PDF" in the print window and turn off the browser\'s own headers and footers.'
              }
            </Text>
          ) : null}
          {planPending ? (
            <Text style={[styles.foot, { color: c.textSecondary }]}>Checking your plan...</Text>
          ) : !exportAllowed ? (
            <Text style={[styles.foot, { color: c.textSecondary }]}>
              PDF export is part of the paid plan. Logging and the on-screen report stay free.
            </Text>
          ) : !hasContent ? (
            <Text style={[styles.foot, { color: c.textSecondary }]}>
              Choose a valid date range with at least one service or contact entry to export.
            </Text>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}

const sessionCount = (n: number) => `${n} ${n === 1 ? 'session' : 'sessions'}`;

function ServiceSummaryCard({ row, dark }: { row: ReportRow; dark: boolean }) {
  const { c } = useTheme();
  const detail = serviceDetailText(row);
  const lines: { label: string; value: string }[] = [
    { label: 'Minutes promised', value: `${formatMinutes(row.promisedMinutes)} min` },
    {
      label: 'Logged as delivered',
      value: `${formatMinutes(row.deliveredMinutes)} min, ${sessionCount(row.deliveredCount)}`,
    },
    {
      label: 'Logged as partial',
      value: `${formatMinutes(row.partialMinutes)} min, ${sessionCount(row.partialCount)}`,
    },
    { label: 'Sessions not logged as delivered', value: String(row.missedCount) },
  ];
  return (
    <View
      testID={`summary-${row.serviceId}`}
      style={[
        styles.card,
        { backgroundColor: c.surface, borderColor: c.border, borderWidth: dark ? 1 : 0 },
        dark ? null : elevation.card,
      ]}
    >
      <Text accessibilityRole="header" style={[styles.cardTitle, { color: c.text }]}>
        {row.serviceName}
      </Text>
      {detail ? <Text style={[styles.detail, { color: c.textSecondary }]}>{detail}</Text> : null}
      {lines.map((l) => (
        <View
          key={l.label}
          style={styles.line}
          accessible
          accessibilityLabel={`${l.label}, ${l.value}`}
        >
          <Text style={[styles.lineLabel, { color: c.textSecondary }]}>{l.label}</Text>
          <Text style={[styles.lineValue, { color: c.text }]}>{l.value}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.lg },
  gap: { gap: spacing.md },
  body: { ...typography.callout },
  range: { ...typography.subhead },
  foot: { ...typography.footnote },
  card: { borderRadius: radii.lg, padding: spacing.lg, gap: spacing.sm },
  cardTitle: { ...typography.headline },
  detail: { ...typography.footnote },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  lineLabel: { ...typography.subhead, flexShrink: 1 },
  lineValue: { ...typography.subhead, fontVariant: ['tabular-nums'] },
  toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  toggleLabel: { ...typography.body },
});
