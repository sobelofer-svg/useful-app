import { useRef, useState } from 'react';

/**
 * Blocks re-entry while a save runs, so a double tap cannot create duplicates.
 * A ref guards synchronously (state updates are async); `saving` drives the disabled button.
 * Call `release()` when the save did not finish the screen (validation or error).
 */
export function useSaveGuard() {
  const lock = useRef(false);
  const [saving, setSaving] = useState(false);
  return {
    saving,
    /** Returns false if a save is already running. */
    begin(): boolean {
      if (lock.current) return false;
      lock.current = true;
      setSaving(true);
      return true;
    },
    release() {
      lock.current = false;
      setSaving(false);
    },
  };
}
