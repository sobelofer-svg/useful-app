import Constants from 'expo-constants';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { DeleteAllModal } from '@/components/DeleteAllModal';
import { NotLegalAdvice } from '@/components/NotLegalAdvice';
import { Button } from '@/components/ui/Button';
import { ChoiceChips } from '@/components/ui/ChoiceChips';
import { FormScreen } from '@/components/ui/Screen';
import { TimeField } from '@/components/ui/TimeField';
import { PRIVACY_POLICY_URL, TERMS_URL } from '@/config';
import { useRepos } from '@/db/RepoContext';
import { disableAppLock, enableAppLock, isAppLockEnabled } from '@/features/appLock';
import { deleteAllData } from '@/features/deleteAllData';
import {
  WEEKDAYS,
  applyReminder,
  getReminderPermission,
  readReminderSettings,
  type ReminderSettings,
  type Weekday,
} from '@/features/reminders';
import { useSaveGuard } from '@/lib/useSaveGuard';
import { radii, spacing, touchTarget, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const APP_VERSION = Constants.expoConfig?.version ?? '1.0.0';

function Section({ title, children }: { title: string; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={[styles.sectionTitle, { color: c.textSecondary }]}>
        {title}
      </Text>
      <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
        {children}
      </View>
    </View>
  );
}

function LinkRow({
  label,
  detail,
  onPress,
  testID,
}: {
  label: string;
  detail?: string;
  onPress?: () => void;
  testID?: string;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      disabled={!onPress}
      onPress={onPress}
      style={styles.row}
    >
      <Text style={[styles.rowLabel, { color: c.text }]}>{label}</Text>
      {detail ? <Text style={[styles.rowDetail, { color: c.textSecondary }]}>{detail}</Text> : null}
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
        trackColor={{ true: c.primary, false: c.track }}
      />
    </View>
  );
}

const openUrl = (url: string) => {
  Linking.openURL(url).catch(() =>
    Alert.alert('Could not open the link', 'Check your connection and try again.'),
  );
};

export function SettingsScreen({
  onEditChild,
  onEditServices,
  onDeleted,
}: {
  onEditChild: () => void;
  onEditServices: () => void;
  /** Called after all data is erased; the route sends the user to Welcome. */
  onDeleted: () => void;
}) {
  const repos = useRepos();
  const { c } = useTheme();
  const reminderGuard = useSaveGuard();
  const lockGuard = useSaveGuard();
  const deleteGuard = useSaveGuard();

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

  const changeReminder = useCallback(
    async (patch: Partial<ReminderSettings>) => {
      if (!reminderGuard.begin()) return;
      const next = { ...reminder, ...patch };
      const result = await applyReminder(repos, next);
      reminderGuard.release();
      if (result === 'ok') {
        setReminder(next);
        setNotifBlocked(false);
      } else if (result === 'denied') {
        setNotifBlocked(true);
        Alert.alert(
          'Notifications are off',
          'To get a weekly reminder, allow notifications for this app in your phone settings.',
          [
            { text: 'Not now', style: 'cancel' },
            { text: 'Open Settings', onPress: openSystemSettings },
          ],
        );
      } else {
        Alert.alert('Could not set the reminder', 'Please try again.');
      }
    },
    [reminder, repos, reminderGuard],
  );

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

  const startDelete = () =>
    Alert.alert('Delete all data?', 'This removes everything stored by this app on this phone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Continue', style: 'destructive', onPress: () => setConfirmOpen(true) },
    ]);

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
      <Section title="Reminders">
        <SwitchRow
          testID="reminder-switch"
          label="Weekly reminder"
          hint="A notification on this phone. Nothing is sent anywhere."
          value={reminder.enabled}
          disabled={reminderGuard.saving}
          onValueChange={(v) => void changeReminder({ enabled: v })}
        />
        {reminder.enabled ? (
          <View style={styles.fields}>
            <ChoiceChips
              label="Day"
              options={WEEKDAYS.map((d) => ({ value: String(d.value), label: d.label }))}
              value={String(reminder.day)}
              onChange={(v) => void changeReminder({ day: Number(v) as Weekday })}
            />
            <TimeField
              testID="reminder-time"
              label="Time"
              value={reminder.time}
              onChange={(time) => void changeReminder({ time })}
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

      <Section title="Your information">
        <LinkRow label="Edit child" onPress={onEditChild} testID="edit-child" />
        <LinkRow label="Edit services" onPress={onEditServices} testID="edit-services" />
      </Section>

      <Section title="About">
        {/* TODO(task 14): open the subscription / paywall screen. */}
        <LinkRow label="Subscription" detail="Coming soon" />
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
  sectionTitle: { ...typography.footnote, textTransform: 'uppercase' },
  card: { borderWidth: 1, borderRadius: radii.lg, overflow: 'hidden' },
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
  rowDetail: { ...typography.callout },
  hint: { ...typography.footnote },
  fields: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, gap: spacing.md },
});
