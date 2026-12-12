import { useMemo, useState } from 'react';
import { Alert, StyleSheet, Text } from 'react-native';

import { Button } from '@/components/ui/Button';
import { ChoiceChips } from '@/components/ui/ChoiceChips';
import { useSaveGuard } from '@/lib/useSaveGuard';
import { FormScreen, HideWhenKeyboardOpen } from '@/components/ui/Screen';
import { FieldError, TextField } from '@/components/ui/TextField';
import { useRepos } from '@/db/RepoContext';
import { useEntitlements } from '@/features/entitlementsContext';
import { PAYWALL_REASON_TEXT, canAddService, planKnown } from '@/features/entitlements';
import {
  FREQUENCY_OPTIONS,
  SERVICE_PRESETS,
  emptyServiceForm,
  presetForName,
  serviceFormToInput,
  serviceToForm,
  validateServiceForm,
  type ServiceFormValues,
} from '@/features/serviceForm';
import { GENERAL_ERROR, toFieldErrors, type FieldErrors } from '@/lib/formErrors';
import { typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const PRESET_OPTIONS = SERVICE_PRESETS.map((p) => ({ value: p, label: p }));

export function ServiceEditScreen({
  serviceId,
  onClose,
  onUpgrade,
}: {
  serviceId?: number;
  onClose: () => void;
  /** Opens the paywall when the free plan's service limit is reached. */
  onUpgrade: () => void;
}) {
  const repos = useRepos();
  const { c } = useTheme();
  const ent = useEntitlements();
  const { isPro } = ent;
  // Adding a service is gated; wait for the plan status instead of flashing the paywall.
  const planPending = !planKnown(ent);
  const child = useMemo(() => repos.child.list()[0], [repos]);
  const existing = useMemo(
    () => (serviceId ? repos.service.get(serviceId) : undefined),
    [repos, serviceId],
  );
  // Editing an existing service is never blocked; only adding a new active one.
  const addBlocked = useMemo(
    () =>
      !existing &&
      !planPending &&
      !canAddService(isPro, child ? repos.service.listByChild(child.id).length : 0),
    [existing, isPro, planPending, child, repos],
  );
  const [values, setValues] = useState<ServiceFormValues>(() =>
    existing ? serviceToForm(existing) : emptyServiceForm(),
  );
  // Choosing "Other" keeps the chip selected while the name is typed.
  const [otherPicked, setOtherPicked] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const guard = useSaveGuard();

  const set = (patch: Partial<ServiceFormValues>) => {
    setValues((v) => ({ ...v, ...patch }));
    setErrors({});
  };

  const preset = otherPicked ? 'Other' : presetForName(values.name);

  const pickPreset = (p: (typeof SERVICE_PRESETS)[number]) => {
    if (p === 'Other') {
      setOtherPicked(true);
      if (presetForName(values.name) !== 'Other') set({ name: '' });
    } else {
      setOtherPicked(false);
      set({ name: p });
    }
  };

  const save = () => {
    if (!existing && planPending) return;
    if (addBlocked) return onUpgrade();
    const found = validateServiceForm(values);
    if (Object.keys(found).length > 0) return setErrors(found);
    if (!child) return setErrors({ name: 'Add your child first' });
    if (!guard.begin()) return;
    const input = serviceFormToInput(values);
    try {
      if (existing) repos.service.update(existing.id, input);
      else repos.service.create({ ...input, childId: child.id, startDate: child.iepStartDate });
    } catch (e) {
      guard.release();
      return setErrors(toFieldErrors(e, ['name', 'minutesRequired']));
    }
    onClose();
  };

  const archive = () => {
    if (!existing) return;
    Alert.alert(
      'Archive this service?',
      'It will be hidden from Home. Sessions you logged are kept.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Archive',
          onPress: () => {
            repos.service.setArchived(existing.id, true);
            onClose();
          },
        },
      ],
    );
  };

  return (
    <FormScreen
      footer={
        <>
          <Button
            label={
              !existing && planPending ? 'Checking plan...' : addBlocked ? 'See paid plan' : 'Save'
            }
            onPress={save}
            disabled={guard.saving || (!existing && planPending)}
            testID="save"
          />
          {existing ? (
            <HideWhenKeyboardOpen>
              <Button label="Archive service" variant="destructive" onPress={archive} />
            </HideWhenKeyboardOpen>
          ) : null}
        </>
      }
    >
      {addBlocked ? (
        <Text testID="service-limit" style={[styles.limit, { color: c.textSecondary }]}>
          {PAYWALL_REASON_TEXT.services}
        </Text>
      ) : null}
      <ChoiceChips label="Type" options={PRESET_OPTIONS} value={preset} onChange={pickPreset} />
      <TextField
        label="Service name"
        value={values.name}
        onChangeText={(name) => set({ name })}
        autoCapitalize="words"
        maxLength={80}
        error={errors.name}
        testID="service-name"
      />
      <TextField
        label="Minutes"
        value={values.minutes}
        onChangeText={(minutes) => set({ minutes })}
        keyboardType="number-pad"
        maxLength={5}
        error={errors.minutesRequired}
        testID="service-minutes"
      />
      <ChoiceChips
        label="How often"
        options={FREQUENCY_OPTIONS}
        value={values.frequency}
        onChange={(frequency) => set({ frequency })}
      />
      <TextField
        label="Provider (optional)"
        value={values.provider}
        onChangeText={(provider) => set({ provider })}
        autoCapitalize="words"
        maxLength={80}
      />
      <TextField
        label="Setting (optional)"
        value={values.setting}
        onChangeText={(setting) => set({ setting })}
        maxLength={80}
        helper="For example: individual, small group, classroom"
      />
      {errors[GENERAL_ERROR] ? <FieldError message={errors[GENERAL_ERROR]} /> : null}
    </FormScreen>
  );
}

const styles = StyleSheet.create({ limit: { ...typography.callout } });
