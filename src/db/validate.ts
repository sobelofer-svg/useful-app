import { toDayNumber } from '../lib/minutes';
import { CONTACT_TYPES, FREQUENCIES, SESSION_STATUSES } from './schema';

export class ValidationError extends Error {
  readonly field: string;
  constructor(field: string, message: string) {
    super(`${field}: ${message}`);
    this.name = 'ValidationError';
    this.field = field;
  }
}

export function assertDate(field: string, value: unknown): asserts value is string {
  if (typeof value !== 'string') throw new ValidationError(field, 'must be a YYYY-MM-DD date');
  try {
    toDayNumber(value);
  } catch {
    throw new ValidationError(field, 'must be a valid YYYY-MM-DD date');
  }
}

export function assertDateOrder(startField: string, start: string, endField: string, end: string) {
  if (toDayNumber(end) < toDayNumber(start)) {
    throw new ValidationError(endField, `must not be before ${startField}`);
  }
}

export function assertInteger(field: string, value: unknown, min: number): asserts value is number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min) {
    throw new ValidationError(field, `must be a whole number of at least ${min}`);
  }
}

export function assertOneOf<T extends string>(
  field: string,
  value: unknown,
  allowed: readonly T[],
): asserts value is T {
  if (!allowed.includes(value as T)) {
    throw new ValidationError(field, `must be one of: ${allowed.join(', ')}`);
  }
}

export function validateChildDates(start: string, end: string) {
  assertDate('iepStartDate', start);
  assertDate('iepEndDate', end);
  assertDateOrder('iepStartDate', start, 'iepEndDate', end);
}

export function validateServiceFields(v: { minutesRequired?: unknown; frequency?: unknown }) {
  if (v.minutesRequired !== undefined) assertInteger('minutesRequired', v.minutesRequired, 1);
  if (v.frequency !== undefined) assertOneOf('frequency', v.frequency, FREQUENCIES);
}

export function validateServiceDates(start: unknown, end: unknown) {
  assertDate('startDate', start);
  if (end !== null && end !== undefined && end !== '') {
    assertDate('endDate', end);
    assertDateOrder('startDate', start, 'endDate', end);
  }
}

export function validateSessionFields(v: { date?: unknown; status?: unknown; minutes?: unknown }) {
  if (v.date !== undefined) assertDate('date', v.date);
  if (v.status !== undefined) assertOneOf('status', v.status, SESSION_STATUSES);
  if (v.minutes !== undefined) assertInteger('minutes', v.minutes, 0);
}

export function validateContactFields(v: { date?: unknown; type?: unknown }) {
  if (v.date !== undefined) assertDate('date', v.date);
  if (v.type !== undefined) assertOneOf('type', v.type, CONTACT_TYPES);
}
