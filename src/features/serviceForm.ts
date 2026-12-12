import type { Service } from '@/db/schema';
import { LIMITS } from '@/features/backup';
import type { FieldErrors } from '@/lib/formErrors';
import type { Frequency } from '@/lib/minutes';

export const SERVICE_PRESETS = ['Speech', 'OT', 'PT', 'Counseling', 'Reading', 'Other'] as const;
export type ServicePreset = (typeof SERVICE_PRESETS)[number];

export const FREQUENCY_OPTIONS: readonly { value: Frequency; label: string }[] = [
  { value: 'week', label: 'Per week' },
  { value: 'month', label: 'Per month' },
  { value: 'iep_period', label: 'Per IEP period' },
];

export function frequencyLabel(f: Frequency): string {
  return FREQUENCY_OPTIONS.find((o) => o.value === f)?.label.toLowerCase() ?? f;
}

export type ServiceFormValues = {
  name: string;
  minutes: string;
  frequency: Frequency;
  provider: string;
  setting: string;
};

export const emptyServiceForm = (): ServiceFormValues => ({
  name: '',
  minutes: '',
  frequency: 'week',
  provider: '',
  setting: '',
});

export const serviceToForm = (s: Service): ServiceFormValues => ({
  name: s.name,
  minutes: String(s.minutesRequired),
  frequency: s.frequency,
  provider: s.provider ?? '',
  setting: s.setting ?? '',
});

/** Whole minutes from user text, or null when not a whole number from `min` to the backup limit. */
export function parseMinutes(text: string, min: number): number | null {
  const t = text.trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return n >= min && n <= LIMITS.minutes ? n : null;
}

/** Validation message for a minutes field that failed `parseMinutes(text, 1)`. */
export function minutesError(text: string): string {
  const t = text.trim();
  return /^\d+$/.test(t) && Number(t) > LIMITS.minutes
    ? `Enter ${LIMITS.minutes.toLocaleString('en-US')} minutes or fewer`
    : 'Enter whole minutes, 1 or more';
}

export function validateServiceForm(v: ServiceFormValues): FieldErrors {
  const errors: FieldErrors = {};
  if (!v.name.trim()) errors.name = 'Enter a service name or pick a preset';
  if (parseMinutes(v.minutes, 1) === null) errors.minutesRequired = minutesError(v.minutes);
  return errors;
}

export function serviceFormToInput(v: ServiceFormValues) {
  return {
    name: v.name.trim(),
    minutesRequired: parseMinutes(v.minutes, 1) as number,
    frequency: v.frequency,
    provider: v.provider.trim() || null,
    setting: v.setting.trim() || null,
  };
}

/** Preset chip currently matching the name (custom names read as "Other"). */
export function presetForName(name: string): ServicePreset | null {
  if (!name.trim()) return null;
  const hit = SERVICE_PRESETS.find(
    (p) => p !== 'Other' && p.toLowerCase() === name.trim().toLowerCase(),
  );
  return hit ?? 'Other';
}
