import type { Repositories } from '@/db/repositories';
import type { Child } from '@/db/schema';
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

/**
 * Creates or updates the child. Services added in the app start on the IEP start date (there is
 * no separate start field in the UI), so when the IEP start changes, services that still start
 * on the old IEP start move with it. Otherwise promised minutes would stay clipped to the old
 * start (or be missing before it). Services with their own start or an end date are left alone.
 */
export function saveChild(
  repos: Repositories,
  existing: Child | undefined,
  values: ChildFormValues,
): Child {
  const input = { ...values, name: values.name.trim() };
  if (!existing) return repos.child.create(input);
  return repos.transaction((tx) => {
    const updated = tx.child.update(existing.id, input) ?? existing;
    if (input.iepStartDate !== existing.iepStartDate) {
      for (const s of tx.service.listByChild(existing.id, { includeArchived: true })) {
        if (s.startDate === existing.iepStartDate && !s.endDate) {
          tx.service.update(s.id, { startDate: input.iepStartDate });
        }
      }
    }
    return updated;
  });
}
