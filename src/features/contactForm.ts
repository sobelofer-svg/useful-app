import { CONTACT_TYPES, type Contact, type ContactType } from '@/db/schema';
import { attachmentFromPath, type AttachmentState } from '@/lib/attachments';
import type { FieldErrors } from '@/lib/formErrors';

export const CONTACT_TYPE_OPTIONS: readonly { value: ContactType; label: string }[] = [
  { value: 'email', label: 'Email' },
  { value: 'call', label: 'Call' },
  { value: 'meeting', label: 'Meeting' },
  { value: 'other', label: 'Other' },
];

export const contactTypeLabel = (t: ContactType) =>
  CONTACT_TYPE_OPTIONS.find((o) => o.value === t)?.label ?? t;

export type ContactFormValues = {
  type: ContactType;
  date: string;
  person: string;
  note: string;
  attachment: AttachmentState;
};

export function newContactForm(today: string): ContactFormValues {
  return {
    type: 'email',
    date: today,
    person: '',
    note: '',
    attachment: attachmentFromPath(null),
  };
}

export function contactToForm(c: Contact): ContactFormValues {
  return {
    type: c.type,
    date: c.date,
    person: c.person ?? '',
    note: c.note,
    attachment: attachmentFromPath(c.attachmentPath),
  };
}

export function validateContactForm(v: ContactFormValues, today: string): FieldErrors {
  const errors: FieldErrors = {};
  if (!CONTACT_TYPES.includes(v.type)) errors.type = 'Choose a contact type';
  if (v.date > today) errors.date = 'Date cannot be in the future';
  if (!v.note.trim()) errors.note = 'Add a short note about this contact';
  return errors;
}

/** Fields written to the DB; the attachment path is resolved separately when saving. */
export function contactFormToInput(v: ContactFormValues) {
  return {
    type: v.type,
    date: v.date,
    person: v.person.trim() || null,
    note: v.note.trim(),
  };
}

export const isContactFormDirty = (a: ContactFormValues, b: ContactFormValues) =>
  JSON.stringify(a) !== JSON.stringify(b);
