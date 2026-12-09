import { useMemo, useState } from 'react';

import { Button } from '@/components/ui/Button';
import { DateField } from '@/components/ui/DateField';
import { FormScreen } from '@/components/ui/Screen';
import { TextField } from '@/components/ui/TextField';
import { useRepos } from '@/db/RepoContext';
import { validateChildForm, type ChildFormValues } from '@/features/childForm';
import { defaultIepEnd, todayYmd } from '@/lib/dates';
import { toFieldErrors, type FieldErrors } from '@/lib/formErrors';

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

  const set = (patch: Partial<ChildFormValues>) => {
    setValues((v) => ({ ...v, ...patch }));
    setErrors({});
  };

  const save = () => {
    const found = validateChildForm(values);
    if (Object.keys(found).length > 0) return setErrors(found);
    const input = { ...values, name: values.name.trim() };
    try {
      if (existing) repos.child.update(existing.id, input);
      else repos.child.create(input);
    } catch (e) {
      return setErrors(toFieldErrors(e));
    }
    onDone();
  };

  return (
    <FormScreen footer={<Button label={existing ? 'Save' : 'Next'} onPress={save} testID="save" />}>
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
        onChange={(iepStartDate) => set({ iepStartDate })}
        error={errors.iepStartDate}
      />
      <DateField
        label="IEP end or review date"
        value={values.iepEndDate}
        onChange={(iepEndDate) => set({ iepEndDate })}
        error={errors.iepEndDate}
      />
    </FormScreen>
  );
}
