import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { Children, useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  Alert,
  AppState,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';

import { DeleteAllModal } from '@/components/DeleteAllModal';
import { NotLegalAdvice } from '@/components/NotLegalAdvice';
import { WebComingSoon } from '@/components/WebComingSoon';
import { Button } from '@/components/ui/Button';
import { ChoiceChips } from '@/components/ui/ChoiceChips';
import { FormScreen } from '@/components/ui/Screen';
import { TimeField } from '@/components/ui/TimeField';
import { PRIVACY_POLICY_URL, TERMS_URL } from '@/config';
import { useRepos } from '@/db/RepoContext';
import { BROWSER_CLEARING_NOTE } from '@/lib/storageProblem';
import { BackupError, formatSummary, summarizeBackup } from '@/features/backup';
import {
  discardStagedBackup,
  exportBackup,
  importWithSafetyCopy,
  pickBackup,
} from '@/features/backupFiles';
import { useEntitlements } from '@/features/entitlementsContext';
import { canExportBackup, planKnown, type PaywallReason } from '@/features/entitlements';
import { manageUrl, statusText } from '@/features/subscriptionText';
import { disableAppLock, enableAppLock, isAppLockEnabled } from '@/features/appLock';
import { deleteAllData } from '@/features/deleteAllData';
import { createReminderController } from '@/features/reminderController';
import {
  WEEKDAYS,
  applyReminder,
  getReminderPermission,
  readReminderSettings,
  syncReminderWithSettings,
  type ReminderChangeResult,
  type ReminderSettings,
  type Weekday,
} from '@/features/reminders';
import { todayYmd } from '@/lib/dates';
import { openUrl } from '@/lib/openUrl';
import { platformFeatures } from '@/lib/platformFeatures';
import { useRefreshOnFocus } from '@/lib/useRefreshOnFocus';
import { useSaveGuard } from '@/lib/useSaveGuard';
import { elevation, radii, spacing, touchTarget, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const APP_VERSION = Constants.expoConfig?.version ?? '1.0.0';

function Section({ title, children }: { title: string; children: ReactNode }) {
  const { c, scheme } = useTheme();
  const items = Children.toArray(children);
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={[styles.sectionTitle, { color: c.textSecondary }]}>
        {title}
      </Text>
      <View
        style={[
          styles.card,
          {
            backgroundColor: c.surface,
            borderColor: c.border,
            borderWidth: scheme === 'dark' ? 1 : 0,
          },
          scheme === 'light' ? elevation.card : null,
        ]}
      >
        {items.map((child, i) => (
          <View key={i}>
            {i > 0 ? (
              <View
                style={[styles.divider, { backgroundColor: c.border }]}
                importantForAccessibility="no"
              />
            ) : null}
            {child}
          </View>
        ))}
      </View>
    </View>
  );
}

function LinkRow({
  label,
  detail,
  onPress,
  unavailable,
  testID,
}: {
  label: string;
  detail?: string;
  onPress?: () => void;
  /** Action exists but is temporarily off (busy or not available): still a button, dimmed. */
  unavailable?: boolean;
  testID?: string;
}) {
  const { c } = useTheme();
  const isButton = !!onPress;
  return (
    <Pressable
      testID={testID}
      accessibilityRole={isButton ? 'button' : 'text'}
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      accessibilityState={isButton ? { disabled: !!unavailable } : undefined}
      disabled={!isButton || unavailable}
      onPress={onPress}
      style={styles.row}
    >
      <Text
        style={[
          styles.rowLabel,
          styles.linkLabel,
          { color: unavailable ? c.disabledText : c.text },
        ]}
      >
        {label}
      </Text>
      {detail ? <Text style={[styles.rowDetail, { color: c.textSecondary }]}>{detail}</Text> : null}
      {onPress ? <Ionicons name="chevron-forward" size={18} color={c.textSecondary} /> : null}
    </Pressable>
  );
}

function SwitchRow({
  label,
  hint,
  value,
  onValueChange,
  disabled,
  testID,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
  disabled?: boolean;
  testID?: string;
}) {
  const { c } = useTheme();
  return (
    <View style={styles.row}>
      <View style={styles.rowText}>
        <Text style={[styles.rowLabel, { color: c.text }]}>{label}</Text>
        {hint ? <Text style={[styles.hint, { color: c.textSecondary }]}>{hint}</Text> : null}
      </View>
      <Switch
        testID={testID}
        accessibilityLabel={label}
        value={value}
        disabled={disabled}
        onValueChange={onValueChange}
        trackColor={{ true: c.primary, false: c.inputBorder }}
      />
    </View>
  );
}

/** Asks whether to import when the copy of current data could not be saved. */
const confirmWithoutCopy = (reason: 'too_large' | 'failed') =>
  new Promise<boolean>((resolve) =>
    Alert.alert(
      'Continue without a copy?',
      reason === 'too_large'
        ? 'Your current data is too large to copy before the import. You can continue without a copy, or cancel and nothing changes.'
        : `A copy of your current data could not be saved ${features.dataPlace}. You can continue without a copy, or cancel and nothing changes.`,
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Continue without copy', style: 'destructive', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    ),
  );

/** Shows a two-button confirmation and resolves true only if the destructive button is pressed. */
const confirmReplace = (title: string, message: string) =>
  new Promise<boolean>((resolve) =>
    Alert.alert(
      title,
      message,
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Replace all data', style: 'destructive', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    ),
  );

const features = platformFeatures(Platform.OS);

export function SettingsScreen({
  onEditChild,
  onEditServices,
  onDeleted,
  onUpgrade,
}: {
  onEditChild: () => void;
  onEditServices: () => void;
  /** Called after all data is erased; the route sends the user to Welcome. */
  onDeleted: () => void;
  /** Opens the paywall. */
  onUpgrade: (reason?: PaywallReason) => void;
}) {
  const repos = useRepos();
  const { c } = useTheme();
  const lockGuard = useSaveGuard();
  const deleteGuard = useSaveGuard();
  const exportGuard = useSaveGuard();
  const importGuard = useSaveGuard();
  const restoreGuard = useSaveGuard();
  const ent = useEntitlements();

  const [reminder, setReminder] = useState<ReminderSettings>(() => readReminderSettings(repos));
  const [notifBlocked, setNotifBlocked] = useState(false);
  const [lockOn, setLockOn] = useState(() => isAppLockEnabled(repos));
  const [confirmOpen, setConfirmOpen] = useState(false);

  // If reminders are on but the system permission was withdrawn, say so instead of failing silently.
  useEffect(() => {
    if (!reminder.enabled) return;
    let alive = true;
    getReminderPermission()
      .then((p) => alive && setNotifBlocked(p !== 'granted'))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [reminder.enabled]);

  const openSystemSettings = () => void Linking.openSettings();

  // Re-read the lock state when the screen regains focus or the app returns to the foreground,
  // so a lock turned off by the lock screen (device passcode removed) is not shown as on.
  const refreshLock = useCallback(() => setLockOn(isAppLockEnabled(repos)), [repos]);
  useRefreshOnFocus(refreshLock);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') refreshLock();
    });
    return () => sub.remove();
  }, [refreshLock]);

  const showReminderResult = useCallback((result: ReminderChangeResult) => {
    if (result === 'denied') {
      setNotifBlocked(true);
      Alert.alert(
        'Notifications are off',
        'To get a weekly reminder, allow notifications for this app in your phone settings.',
        [
          { text: 'Not now', style: 'cancel' },
          { text: 'Open Settings', onPress: openSystemSettings },
        ],
      );
    } else if (result === 'error') {
      Alert.alert('Could not set the reminder', 'Please try again.');
    }
  }, []);

  // The screen shows every change at once. Saving runs behind it: changes are debounced, and only
  // the newest selection is saved and scheduled, so fast spinner ticks are never dropped.
  const [controller] = useState(() =>
    createReminderController({
      initial: reminder,
      apply: (next) => applyReminder(repos, next),
      onChange: setReminder,
      onSaved: () => setNotifBlocked(false),
      onFailed: (result, lastSaved) => {
        setReminder(lastSaved);
        showReminderResult(result);
      },
    }),
  );
  // Save a pending change if the screen closes before the debounce fires.
  useEffect(() => () => void controller.flush(), [controller]);

  const changeReminder = (patch: Partial<ReminderSettings>) => controller.change(patch);

  const changeLock = async (on: boolean) => {
    if (!lockGuard.begin()) return;
    try {
      if (!on) {
        disableAppLock(repos);
        setLockOn(false);
        return;
      }
      const result = await enableAppLock(repos);
      if (result === 'ok') setLockOn(true);
      else if (result === 'unsupported') {
        Alert.alert(
          'App lock is not available',
          'Set up Face ID, a fingerprint or a passcode in your phone settings, then try again.',
          [
            { text: 'Not now', style: 'cancel' },
            { text: 'Open Settings', onPress: openSystemSettings },
          ],
        );
      }
    } finally {
      lockGuard.release();
    }
  };

  const startExport = async () => {
    if (!planKnown(ent)) return;
    if (!canExportBackup(ent.isPro)) return onUpgrade('backup');
    if (!exportGuard.begin()) return;
    try {
      const { missingFiles } = await exportBackup(repos, {
        exportedOn: todayYmd(),
        appVersion: APP_VERSION,
      });
      if (missingFiles > 0) {
        Alert.alert(
          'Backup created',
          `${missingFiles} ${missingFiles === 1 ? 'photo or attachment' : 'photos or attachments'} could not be found ${features.dataPlace} and ${missingFiles === 1 ? 'was' : 'were'} left out.`,
        );
      }
    } catch (e) {
      Alert.alert(
        'Could not create the backup',
        e instanceof BackupError ? e.message : 'Please try again.',
      );
    } finally {
      exportGuard.release();
    }
  };

  const startImport = async () => {
    if (!importGuard.begin()) return;
    try {
      // Everything is read and checked first; nothing in the app's storage changes until the user agrees.
      const picked = await pickBackup();
      if (picked.status === 'canceled') return;
      const summary = formatSummary(summarizeBackup(picked.parsed.data));
      const ok = await confirmReplace(
        'Replace all data with this backup?',
        `This backup has ${summary}.\n\nImporting replaces everything currently stored in this app ${features.dataPlace}. Reminder settings are restored.${features.appLock ? ' App lock is not restored, so it stays as set on this phone.' : ''}\n\nA copy of your current data is kept ${features.dataPlace} until the import finishes. After that, this cannot be undone.`,
      );
      if (!ok) return;
      const done = await importWithSafetyCopy(repos, picked.parsed, {
        appVersion: APP_VERSION,
        continueWithoutCopy: confirmWithoutCopy,
      });
      if (!done) return;
      // Reminder preferences came back with the data: show them and put the notification in step.
      const restored = readReminderSettings(repos);
      controller.reset(restored);
      const sync = await syncReminderWithSettings(repos);
      setNotifBlocked(sync === 'denied');
      const reminderNote =
        sync === 'denied'
          ? ' Notifications are turned off for this app, so the weekly reminder will not appear.'
          : sync === 'error'
            ? ' The weekly reminder could not be scheduled; check Settings > Reminders.'
            : '';
      Alert.alert('Backup imported', `Restored ${formatSummary(done)}.${reminderNote}`);
    } catch (e) {
      Alert.alert(
        'Could not import the backup',
        `${e instanceof BackupError ? e.message : 'The file could not be read.'} Nothing ${features.dataPlace} was changed.`,
      );
    } finally {
      // Files read from the chosen backup stay on the phone only while the import is pending.
      discardStagedBackup();
      importGuard.release();
    }
  };

  const startRestore = async () => {
    if (!restoreGuard.begin()) return;
    try {
      const outcome = await ent.restore();
      Alert.alert(
        outcome === 'restored'
          ? 'Purchase restored'
          : outcome === 'none'
            ? 'Nothing to restore'
            : 'Could not restore purchases',
        outcome === 'restored'
          ? 'Your paid plan is active.'
          : outcome === 'none'
            ? 'No earlier purchase was found for this account.'
            : 'Check your connection and try again.',
      );
    } finally {
      restoreGuard.release();
    }
  };

  const startDelete = () =>
    Alert.alert(
      'Delete all data?',
      `This removes everything stored by this app ${features.dataPlace}.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Continue', style: 'destructive', onPress: () => setConfirmOpen(true) },
      ],
    );

  const confirmDelete = async () => {
    if (!deleteGuard.begin()) return;
    try {
      await deleteAllData(repos);
      setConfirmOpen(false);
      onDeleted();
    } catch {
      Alert.alert('Could not delete data', 'Nothing was removed. Please try again.');
    } finally {
      deleteGuard.release();
    }
  };

  return (
    <FormScreen>
      {features.webComingSoon ? <WebComingSoon /> : null}

      {features.reminders ? (
        <Section title="Reminders">
          <SwitchRow
            testID="reminder-switch"
            label="Weekly reminder"
            hint="A notification on this phone. Nothing is sent anywhere."
            value={reminder.enabled}
            onValueChange={(v) => changeReminder({ enabled: v })}
          />
          {reminder.enabled ? (
            <View style={styles.fields}>
              <ChoiceChips
                label="Day"
                options={WEEKDAYS.map((d) => ({ value: String(d.value), label: d.label }))}
                value={String(reminder.day)}
                onChange={(v) => changeReminder({ day: Number(v) as Weekday })}
              />
              <TimeField
                testID="reminder-time"
                label="Time"
                value={reminder.time}
                onChange={(time) => changeReminder({ time })}
              />
              {notifBlocked ? (
                <View style={styles.fields}>
                  <Text style={[styles.hint, { color: c.warning }]}>
                    Notifications are turned off for this app, so the reminder will not appear.
                  </Text>
                  <Button
                    label="Open Settings"
                    variant="secondary"
                    compact
                    onPress={openSystemSettings}
                  />
                </View>
              ) : null}
            </View>
          ) : null}
        </Section>
      ) : null}

      {features.appLock ? (
        <Section title="Privacy">
          <SwitchRow
            testID="lock-switch"
            label="App lock"
            hint="Ask for Face ID, fingerprint or passcode when the app opens."
            value={lockOn}
            disabled={lockGuard.saving}
            onValueChange={(v) => void changeLock(v)}
          />
        </Section>
      ) : null}

      <Section title="Your information">
        <LinkRow label="Edit child" onPress={onEditChild} testID="edit-child" />
        <LinkRow label="Edit services" onPress={onEditServices} testID="edit-services" />
      </Section>

      <Section title="Subscription">
        {ent.mode === 'web' ? (
          <>
            <LinkRow
              testID="plan-status"
              label="Plan"
              detail={ent.isPro ? 'All features available in this preview' : 'Free plan'}
            />
            <View style={styles.fields}>
              <Text testID="web-plans-note" style={[styles.hint, { color: c.textSecondary }]}>
                Plans are available in the phone app.
              </Text>
            </View>
          </>
        ) : (
          <>
            <LinkRow testID="plan-status" label="Plan" detail={statusText(ent.info)} />
            {ent.isPro ? (
              <LinkRow
                testID="manage-subscription"
                label="Manage subscription"
                onPress={() => openUrl(manageUrl(ent.info, Platform.OS))}
              />
            ) : (
              <LinkRow testID="see-paid-plan" label="See paid plan" onPress={() => onUpgrade()} />
            )}
            <LinkRow
              testID="restore-purchases"
              label="Restore purchases"
              onPress={() => void startRestore()}
              unavailable={ent.mode !== 'live' || restoreGuard.saving}
            />
            {ent.mode !== 'live' ? (
              <View style={styles.fields}>
                <Text
                  testID="purchases-unavailable"
                  style={[styles.hint, { color: c.textSecondary }]}
                >
                  {ent.mode === 'dev'
                    ? 'Development mode: no RevenueCat key is set, so real purchases are off.'
                    : 'Purchases are not available in this version of the app.'}
                </Text>
              </View>
            ) : null}
            {ent.mode === 'dev' && __DEV__ ? (
              <SwitchRow
                testID="dev-pro-switch"
                label="Development only: paid plan"
                hint="Pretends the paid plan is active. Not in release builds."
                value={ent.isPro}
                onValueChange={ent.setDevPro}
              />
            ) : null}
          </>
        )}
      </Section>

      <Section title="Backup">
        <LinkRow
          testID="export-backup"
          label="Export backup file"
          detail={!planKnown(ent) ? 'Checking plan...' : ent.isPro ? undefined : 'Paid plan'}
          onPress={() => void startExport()}
          unavailable={exportGuard.saving || !planKnown(ent)}
        />
        <LinkRow
          testID="import-backup"
          label="Import backup file"
          onPress={() => void startImport()}
          unavailable={importGuard.saving}
        />
        <View style={styles.fields}>
          <Text style={[styles.hint, { color: c.textSecondary }]}>
            A backup is one file with your child&apos;s records and photos. It is not encrypted, so
            keep it somewhere private. Importing replaces all data {features.dataPlace} and restores
            reminder settings{features.appLock ? ', but not app lock' : ''}. It is always free.
          </Text>
          {features.isWeb ? (
            <Text style={[styles.hint, { color: c.textSecondary }]}>{BROWSER_CLEARING_NOTE}</Text>
          ) : null}
        </View>
      </Section>

      <Section title="About">
        <LinkRow
          testID="privacy-link"
          label="Privacy policy"
          onPress={() => openUrl(PRIVACY_POLICY_URL)}
        />
        <LinkRow testID="terms-link" label="Terms" onPress={() => openUrl(TERMS_URL)} />
        <LinkRow label="Version" detail={APP_VERSION} />
      </Section>

      <NotLegalAdvice />

      <Button
        testID="delete-all"
        label="Delete all data"
        variant="destructive"
        onPress={startDelete}
      />

      <DeleteAllModal
        visible={confirmOpen}
        busy={deleteGuard.saving}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => void confirmDelete()}
      />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  sectionTitle: {
    ...typography.caption,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    paddingHorizontal: spacing.xs,
  },
  // No overflow:hidden: it would clip the light-mode shadow. Row backgrounds are transparent.
  card: { borderRadius: radii.lg },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: spacing.lg },
  row: {
    minHeight: touchTarget.android,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  rowText: { flex: 1, gap: spacing.xxs },
  rowLabel: { ...typography.body },
  linkLabel: { flex: 1 },
  rowDetail: { ...typography.callout },
  hint: { ...typography.footnote },
  fields: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, gap: spacing.md },
});
