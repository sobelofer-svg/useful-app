import { ValidationError } from '@/db/repositories';

export type FieldErrors = Record<string, string>;

/** Key for messages that belong to no rendered field; screens show it as a general error. */
export const GENERAL_ERROR = 'general';

/**
 * Maps a repository ValidationError to `{ field: message }`; rethrows anything else.
 * Pass the field keys the screen renders: errors for any other key go to `general`.
 */
export function toFieldErrors(e: unknown, renderedFields?: readonly string[]): FieldErrors {
  if (e instanceof ValidationError) {
    const message = e.message.replace(/^[^:]+:\s*/, '').replace(/^./, (c) => c.toUpperCase());
    const key = !renderedFields || renderedFields.includes(e.field) ? e.field : GENERAL_ERROR;
    return { [key]: message };
  }
  throw e;
}
