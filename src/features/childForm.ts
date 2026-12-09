import { isValidYmd } from '@/lib/dates';
import { toDayNumber } from '@/lib/minutes';
import type { FieldErrors } from '@/lib/formErrors';

export type ChildFormValues = { name: string; iepStartDate: string; iepEndDate: string };

export function validateChildForm(v: ChildFormValues): FieldErrors {
  const errors: FieldErrors = {};
  if (!v.name.trim()) errors.name = 'Enter a first name or nickname';
  if (!isValidYmd(v.iepStartDate)) errors.iepStartDate = 'Choose a start date';
  if (!isValidYmd(v.iepEndDate)) errors.iepEndDate = 'Choose an end or review date';
  if (
    !errors.iepStartDate &&
    !errors.iepEndDate &&
    toDayNumber(v.iepEndDate) < toDayNumber(v.iepStartDate)
  ) {
    errors.iepEndDate = 'The end date must not be before the start date';
  }
  return errors;
}
