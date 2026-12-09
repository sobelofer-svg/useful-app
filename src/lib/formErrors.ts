import { ValidationError } from '@/db/repositories';

export type FieldErrors = Record<string, string>;

/** Maps a repository ValidationError to `{ field: message }`; rethrows anything else. */
export function toFieldErrors(e: unknown): FieldErrors {
  if (e instanceof ValidationError) {
    return { [e.field]: e.message.replace(/^[^:]+:\s*/, '').replace(/^./, (c) => c.toUpperCase()) };
  }
  throw e;
}
