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
  CONTACT_TYPE_OPTIONS,
  contactFormToInput,
  contactToForm,
  isContactFormDirty,
  newContactForm,
  validateContactForm,
  type ContactFormValues,
} from '@/features/contactForm';
import { commitAttachment, deleteAttachment, finalizeAttachment } from '@/lib/attachments';
import { todayYmd } from '@/lib/dates';
import { GENERAL_ERROR, toFieldErrors, type FieldErrors } from '@/lib/formErrors';
import { useSaveGuard } from '@/lib/useSaveGuard';
import { useDiscardGuard } from '@/lib/useDiscardGuard';
import { typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const RENDERED_FIELDS = ['type', 'date', 'note'];

type Props = {
  /** Edit mode: the contact to change. */
  contactId?: number;
  onClose: () => void;
};

export function ContactScreen({ contactId, onClose }: Props) {
  const repos = useRepos();
  const { c } = useTheme();
  const existing = useMemo(
    () => (contactId ? repos.contact.get(contactId) : undefined),
    [repos, contactId],
  );
  const child = useMemo(() => repos.child.list()[0], [repos]);
  const initial = useMemo<ContactFormValues | null>(() => {
    if (existing) return contactToForm(existing);
    if (contactId !== undefined) return null; // unknown id: do not silently start a new contact
    return child ? newContactForm(todayYmd()) : null;
  }, [existing, child, contactId]);

  const [values, setValues] = useState<ContactFormValues | null>(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const guard = useSaveGuard();
  const allowClose = useDiscardGuard(
    values !== null && initial !== null && isContactFormDirty(values, initial),
  );
  const close = () => {
    allowClose();
    onClose();
  };

  if (!values || !initial) {
    return (
      <FormScreen raised>
        <Text accessibilityRole="header" style={[styles.title, { color: c.text }]}>
          {contactId !== undefined ? 'Edit contact' : 'Add contact'}
        </Text>
        <Text style={[styles.body, { color: c.textSecondary }]}>
          {contactId !== undefined ? 'This contact could not be found.' : 'Add your child first.'}
        </Text>
        <Button label="Close" variant="secondary" onPress={onClose} />
      </FormScreen>
    );
  }

  const set = (patch: Partial<ContactFormValues>) => {
    setValues((v) => (v ? { ...v, ...patch } : v));
    setErrors({});
  };

  const save = async () => {
    const found = validateContactForm(values, todayYmd());
    if (Object.keys(found).length > 0) return setErrors(found);
    if (!guard.begin()) return;
    const previous = existing?.attachmentPath ?? null;
    let attachmentPath: string | null = null;
    try {
      attachmentPath = await commitAttachment(values.attachment);
      const input = { ...contactFormToInput(values), attachmentPath };
      if (existing) repos.contact.update(existing.id, input);
      else if (child) repos.contact.create({ ...input, childId: child.id });
    } catch (e) {
      if (attachmentPath !== values.attachment.path) deleteAttachment(attachmentPath);
      guard.release();
      return setErrors(toFieldErrors(e, RENDERED_FIELDS));
    }
    finalizeAttachment(previous, attachmentPath);
    close();
  };

  const remove = () => {
    if (!existing) return;
    Alert.alert('Delete this contact?', 'This removes it from your record.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          try {
            repos.contact.delete(existing.id);
          } catch {
            return setErrors({
              [GENERAL_ERROR]: 'Could not delete this contact. Please try again.',
            });
          }
          deleteAttachment(existing.attachmentPath);
          close();
        },
      },
    ]);
  };

  return (
    <FormScreen
      raised
      footer={
        <>
          <Button label="Save" onPress={() => void save()} disabled={guard.saving} testID="save" />
          {existing ? (
            <HideWhenKeyboardOpen>
              <Button
                label="Delete contact"
                variant="destructive"
                onPress={remove}
                testID="delete"
              />
            </HideWhenKeyboardOpen>
          ) : null}
        </>
      }
    >
      <SheetHeader title={existing ? 'Edit contact' : 'Add contact'} onCancel={onClose} />
      <ChoiceChips
        label="Type"
        options={CONTACT_TYPE_OPTIONS}
        value={values.type}
        onChange={(type) => set({ type })}
      />
      {errors.type ? <FieldError message={errors.type} /> : null}
      <DateField
        label="Date"
        value={values.date}
        onChange={(date) => set({ date })}
        error={errors.date}
        maximumDate={todayYmd()}
      />
      <TextField
        label="Person or role (optional)"
        value={values.person}
        onChangeText={(person) => set({ person })}
        maxLength={120}
        testID="person"
      />
      <TextField
        label="Note"
        value={values.note}
        onChangeText={(note) => set({ note })}
        multiline
        maxLength={2000}
        error={errors.note}
        testID="note"
      />
      <AttachmentField
        label="Screenshot or photo (optional)"
        value={values.attachment}
        onChange={(update) => {
          setValues((v) => (v ? { ...v, attachment: update(v.attachment) } : v));
          setErrors({});
        }}
        testID="attachment"
      />
      {errors[GENERAL_ERROR] ? <FieldError message={errors[GENERAL_ERROR]} /> : null}
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  title: { ...typography.headline, textAlign: 'center' },
  body: { ...typography.body },
});
