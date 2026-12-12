import { useMemo, useState } from 'react';
import { Alert, StyleSheet, Text } from 'react-native';

import { AttachmentField } from '@/components/ui/AttachmentField';
import { Button } from '@/components/ui/Button';
import { ChoiceChips } from '@/components/ui/ChoiceChips';
import { DateField } from '@/components/ui/DateField';
import { FormScreen, HideWhenKeyboardOpen } from '@/components/ui/Screen';
import { SheetHeader } from '@/components/ui/SheetHeader';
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
import { commitAttachment, deleteAttachment, finalizeAttachment } from '@/lib/attachments';
import { todayYmd } from '@/lib/dates';
import { useSaveGuard } from '@/lib/useSaveGuard';
import { useDiscardGuard } from '@/lib/useDiscardGuard';
import { GENERAL_ERROR, toFieldErrors, type FieldErrors } from '@/lib/formErrors';
import { typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const RENDERED_FIELDS = ['minutes', 'date', 'status'];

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
    // An explicit but unknown (e.g. archived) service is not replaced by another one.
    const svc = serviceId === undefined ? services[0] : services.find((s) => s.id === serviceId);
    return svc ? newSessionForm(svc, todayYmd()) : null;
  }, [existing, services, serviceId]);

  const [values, setValues] = useState<SessionFormValues | null>(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const guard = useSaveGuard();
  const allowClose = useDiscardGuard(
    values !== null && initial !== null && isSessionFormDirty(values, initial),
  );
  const close = () => {
    allowClose();
    onClose();
  };

  if (!values || !initial) {
    const unknownService = !existing && serviceId !== undefined && services.length > 0;
    return (
      <FormScreen raised>
        <Text accessibilityRole="header" style={[styles.title, { color: c.text }]}>
          Log session
        </Text>
        <Text style={[styles.body, { color: c.textSecondary }]}>
          {unknownService
            ? 'This service could not be found. It may have been archived.'
            : 'Add a service first.'}
        </Text>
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

  const save = async () => {
    const found = validateSessionForm(values);
    if (Object.keys(found).length > 0) return setErrors(found);
    if (!guard.begin()) return;
    const previous = existing?.photoPath ?? null;
    let photoPath: string | null = null;
    try {
      photoPath = await commitAttachment(values.photo);
      const input = { ...sessionFormToInput(values), photoPath };
      if (existing) repos.session.update(existing.id, input);
      else repos.session.create(input);
    } catch (e) {
      if (photoPath !== values.photo.path) deleteAttachment(photoPath);
      guard.release();
      return setErrors(toFieldErrors(e, RENDERED_FIELDS));
    }
    finalizeAttachment(previous, photoPath);
    close();
  };

  const remove = () => {
    if (!existing) return;
    Alert.alert('Delete this session?', 'This removes it from your record.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          try {
            repos.session.delete(existing.id);
          } catch {
            return setErrors({
              [GENERAL_ERROR]: 'Could not delete this session. Please try again.',
            });
          }
          deleteAttachment(existing.photoPath);
          close();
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
          <Button label="Save" onPress={() => void save()} disabled={guard.saving} testID="save" />
          {existing ? (
            <HideWhenKeyboardOpen>
              <Button
                label="Delete session"
                variant="destructive"
                onPress={remove}
                testID="delete"
              />
            </HideWhenKeyboardOpen>
          ) : null}
        </>
      }
    >
      <SheetHeader title={existing ? 'Edit session' : 'Log session'} onCancel={onClose} />

      {serviceOptions.length > 1 ? (
        <ChoiceChips
          label="Service"
          options={serviceOptions.map((s) => ({ value: String(s.id), label: s.name }))}
          value={String(values.serviceId)}
          onChange={(id) => {
            const next = serviceOptions.find((s) => String(s.id) === id);
            if (!next) return;
            // Re-prefill minutes only if they are still the previous service's default
            // (or the session is Delivered); Missed stays at 0 and typed values are kept.
            const untouched = values.minutes === String(service?.minutesRequired);
            set({
              serviceId: next.id,
              ...((values.status === 'delivered' || untouched) && values.status !== 'missed'
                ? { minutes: String(next.minutesRequired) }
                : {}),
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
        maximumDate={todayYmd()}
      />
      <TextField
        label="Note (optional)"
        value={values.note}
        onChangeText={(note) => set({ note })}
        multiline
        maxLength={1000}
        testID="note"
      />
      <AttachmentField
        label="Photo (optional)"
        value={values.photo}
        onChange={(update) => {
          setValues((v) => (v ? { ...v, photo: update(v.photo) } : v));
          setErrors({});
        }}
        testID="photo"
      />
      {errors.status ? <FieldError message={errors.status} /> : null}
      {errors[GENERAL_ERROR] ? <FieldError message={errors[GENERAL_ERROR]} /> : null}
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  title: { ...typography.headline, textAlign: 'center' },
  body: { ...typography.body },
  serviceName: { ...typography.title2 },
});
