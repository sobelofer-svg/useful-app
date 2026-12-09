import { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { ChoiceChips } from '@/components/ui/ChoiceChips';
import { DateField } from '@/components/ui/DateField';
import { FormScreen } from '@/components/ui/Screen';
import { FieldError, TextField } from '@/components/ui/TextField';
import { useRepos } from '@/db/RepoContext';
import {
  STATUS_OPTIONS,
  changeStatus,
  isSessionFormDirty,
  newSessionForm,
  sessionFormToInput,
  sessionToForm,
  validateSessionForm,
  type SessionFormValues,
} from '@/features/sessionForm';
import { todayYmd } from '@/lib/dates';
import { toFieldErrors, type FieldErrors } from '@/lib/formErrors';
import { spacing, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = {
  /** New session: the service to log for. */
  serviceId?: number;
  /** Edit mode: the session to change. */
  sessionId?: number;
  onClose: () => void;
};

export function LogSessionScreen({ serviceId, sessionId, onClose }: Props) {
  const repos = useRepos();
  const { c } = useTheme();
  const existing = useMemo(
    () => (sessionId ? repos.session.get(sessionId) : undefined),
    [repos, sessionId],
  );
  const services = useMemo(() => {
    const child = repos.child.list()[0];
    return child ? repos.service.listByChild(child.id) : [];
  }, [repos]);
  const initial = useMemo<SessionFormValues | null>(() => {
    if (existing) return sessionToForm(existing);
    const svc = services.find((s) => s.id === serviceId) ?? services[0];
    return svc ? newSessionForm(svc, todayYmd()) : null;
  }, [existing, services, serviceId]);

  const [values, setValues] = useState<SessionFormValues | null>(initial);
  const [errors, setErrors] = useState<FieldErrors>({});

  if (!values || !initial) {
    return (
      <FormScreen raised>
        <Text style={[styles.title, { color: c.text }]}>Log session</Text>
        <Text style={[styles.body, { color: c.textSecondary }]}>Add a service first.</Text>
        <Button label="Close" variant="secondary" onPress={onClose} />
      </FormScreen>
    );
  }

  // An archived service stays selectable when editing one of its sessions.
  const serviceOptions = [...services];
  if (existing && !serviceOptions.some((s) => s.id === existing.serviceId)) {
    const own = repos.service.get(existing.serviceId);
    if (own) serviceOptions.push(own);
  }
  const service = serviceOptions.find((s) => s.id === values.serviceId) ?? serviceOptions[0];

  const set = (patch: Partial<SessionFormValues>) => {
    setValues((v) => (v ? { ...v, ...patch } : v));
    setErrors({});
  };

  const cancel = () => {
    if (!isSessionFormDirty(values, initial)) return onClose();
    Alert.alert('Discard changes?', undefined, [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: onClose },
    ]);
  };

  const save = () => {
    const found = validateSessionForm(values);
    if (Object.keys(found).length > 0) return setErrors(found);
    try {
      const input = sessionFormToInput(values);
      if (existing) repos.session.update(existing.id, input);
      else repos.session.create({ ...input, photoPath: null });
    } catch (e) {
      return setErrors(toFieldErrors(e));
    }
    onClose();
  };

  const remove = () => {
    if (!existing) return;
    Alert.alert('Delete this session?', 'This removes it from your record.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          repos.session.delete(existing.id);
          onClose();
        },
      },
    ]);
  };

  const missed = values.status === 'missed';

  return (
    <FormScreen
      raised
      footer={
        <>
          <Button label="Save" onPress={save} testID="save" />
          {existing ? (
            <Button label="Delete session" variant="destructive" onPress={remove} testID="delete" />
          ) : null}
        </>
      }
    >
      <View style={[styles.grabber, { backgroundColor: c.border }]} />
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancel"
          onPress={cancel}
          hitSlop={8}
          style={styles.cancel}
        >
          <Text style={[styles.cancelText, { color: c.primary }]}>Cancel</Text>
        </Pressable>
        <Text accessibilityRole="header" style={[styles.title, { color: c.text }]}>
          {existing ? 'Edit session' : 'Log session'}
        </Text>
        <View style={styles.cancel} />
      </View>

      {serviceOptions.length > 1 ? (
        <ChoiceChips
          label="Service"
          options={serviceOptions.map((s) => ({ value: String(s.id), label: s.name }))}
          value={String(values.serviceId)}
          onChange={(id) => {
            const next = serviceOptions.find((s) => String(s.id) === id);
            if (!next) return;
            // Re-prefill minutes from the new service unless the session is Missed.
            set({
              serviceId: next.id,
              minutes: values.status === 'missed' ? '0' : String(next.minutesRequired),
            });
          }}
        />
      ) : (
        <Text style={[styles.serviceName, { color: c.text }]}>{service?.name}</Text>
      )}
      <ChoiceChips
        segmented
        label="Status"
        options={STATUS_OPTIONS}
        value={values.status}
        onChange={(status) =>
          service && setValues((v) => (v ? changeStatus(v, status, service) : v))
        }
      />
      <TextField
        label="Minutes"
        value={values.minutes}
        onChangeText={(minutes) => set({ minutes })}
        keyboardType="number-pad"
        maxLength={5}
        editable={!missed}
        error={errors.minutes}
        helper={missed ? 'Missed sessions are recorded with 0 minutes' : undefined}
        testID="minutes"
      />
      <DateField
        label="Date"
        value={values.date}
        onChange={(date) => set({ date })}
        error={errors.date}
      />
      <TextField
        label="Note (optional)"
        value={values.note}
        onChangeText={(note) => set({ note })}
        multiline
        maxLength={1000}
        testID="note"
      />
      {errors.status ? <FieldError message={errors.status} /> : null}
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  grabber: { width: 36, height: 5, borderRadius: 3, alignSelf: 'center', marginTop: -spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cancel: { minWidth: 72, minHeight: 44, justifyContent: 'center' },
  cancelText: { ...typography.body },
  title: { ...typography.headline, textAlign: 'center' },
  body: { ...typography.body },
  serviceName: { ...typography.title2 },
});
