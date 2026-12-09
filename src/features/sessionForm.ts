import type { Service, Session } from '@/db/schema';
import type { FieldErrors } from '@/lib/formErrors';
import type { SessionStatus } from '@/lib/minutes';

import { parseMinutes } from './serviceForm';

export const STATUS_OPTIONS: readonly { value: SessionStatus; label: string }[] = [
  { value: 'delivered', label: 'Delivered' },
  { value: 'partial', label: 'Partial' },
  { value: 'missed', label: 'Missed' },
];

export type SessionFormValues = {
  serviceId: number;
  status: SessionStatus;
  minutes: string;
  date: string;
  note: string;
};

/** Fast-path defaults: Delivered, minutes from the service, today. */
export function newSessionForm(service: Service, today: string): SessionFormValues {
  return {
    serviceId: service.id,
    status: 'delivered',
    minutes: String(service.minutesRequired),
    date: today,
    note: '',
  };
}

export function sessionToForm(s: Session): SessionFormValues {
  return {
    serviceId: s.serviceId,
    status: s.status,
    minutes: String(s.minutes),
    date: s.date,
    note: s.note ?? '',
  };
}

/** Missed forces 0 minutes; leaving Missed restores the service's minutes. */
export function changeStatus(
  v: SessionFormValues,
  status: SessionStatus,
  service: Service,
): SessionFormValues {
  if (status === v.status) return v;
  if (status === 'missed') return { ...v, status, minutes: '0' };
  if (v.status === 'missed') return { ...v, status, minutes: String(service.minutesRequired) };
  return { ...v, status };
}

export function validateSessionForm(v: SessionFormValues): FieldErrors {
  const errors: FieldErrors = {};
  if (v.status !== 'missed' && parseMinutes(v.minutes, 1) === null) {
    errors.minutes = 'Enter whole minutes, 1 or more';
  }
  return errors;
}

export function sessionFormToInput(v: SessionFormValues) {
  return {
    serviceId: v.serviceId,
    status: v.status,
    minutes: v.status === 'missed' ? 0 : (parseMinutes(v.minutes, 1) as number),
    date: v.date,
    note: v.note.trim() || null,
  };
}

export const isSessionFormDirty = (a: SessionFormValues, b: SessionFormValues) =>
  JSON.stringify(a) !== JSON.stringify(b);
