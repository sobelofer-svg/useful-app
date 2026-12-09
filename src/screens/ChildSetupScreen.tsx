import { useMemo, useState } from 'react';

import { Button } from '@/components/ui/Button';
import { DateField } from '@/components/ui/DateField';
import { FormScreen } from '@/components/ui/Screen';
import { FieldError, TextField } from '@/components/ui/TextField';
import { useRepos } from '@/db/RepoContext';
import { saveChild, validateChildForm, type ChildFormValues } from '@/features/childForm';
import { defaultIepEnd, todayYmd } from '@/lib/dates';
import { GENERAL_ERROR, toFieldErrors, type FieldErrors } from '@/lib/formErrors';
import { useSaveGuard } from '@/lib/useSaveGuard';

export function ChildSetupScreen({ onDone }: { onDone: () => void }) {
  const repos = useRepos();
  const existing = useMemo(() => repos.child.list()[0], [repos]);
  const [values, setValues] = useState<ChildFormValues>(() => {
    if (existing) {
      return {
        name: existing.name,
        iepStartDate: existing.iepStartDate,
        iepEndDate: existing.iepEndDate,
      };
    }
    const today = todayYmd();
    return { name: '', iepStartDate: today, iepEndDate: defaultIepEnd(today) };
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const guard = useSaveGuard();
  // On first setup the end date follows the start date until the user picks one themselves.
  const [endEdited, setEndEdited] = useState(false);

  const set = (patch: Partial<ChildFormValues>) => {
    setValues((v) => ({ ...v, ...patch }));
    setErrors({});
  };

  const save = () => {
    const found = validateChildForm(values);
    if (Object.keys(found).length > 0) return setErrors(found);
    if (!guard.begin()) return;
    try {
      saveChild(repos, existing, values);
    } catch (e) {
      guard.release();
      return setErrors(toFieldErrors(e, ['name', 'iepStartDate', 'iepEndDate']));
    }
    onDone();
  };

  return (
    <FormScreen
      footer={
        <Button
          label={existing ? 'Save' : 'Next'}
          onPress={save}
          disabled={guard.saving}
          testID="save"
        />
      }
    >
      <TextField
        label="First name or nickname"
        value={values.name}
        onChangeText={(name) => set({ name })}
        autoCapitalize="words"
        maxLength={60}
        error={errors.name}
        testID="child-name"
      />
      <DateField
        label="IEP start date"
        value={values.iepStartDate}
        onChange={(iepStartDate) =>
          set(
            existing || endEdited
              ? { iepStartDate }
              : { iepStartDate, iepEndDate: defaultIepEnd(iepStartDate) },
          )
        }
        error={errors.iepStartDate}
      />
      <DateField
        label="IEP end or review date"
        value={values.iepEndDate}
        onChange={(iepEndDate) => {
          setEndEdited(true);
          set({ iepEndDate });
        }}
        error={errors.iepEndDate}
      />
      {errors[GENERAL_ERROR] ? <FieldError message={errors[GENERAL_ERROR]} /> : null}
    </FormScreen>
  );
}
