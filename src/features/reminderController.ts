import { createLatestWins } from '@/lib/latestWins';

import type { ReminderChangeResult, ReminderSettings } from './reminders';

/**
 * Keeps the reminder the user sees ahead of what is saved. `change` updates the wanted value at
 * once and saves it behind the scenes: debounced for day/time ticks, immediate for on/off, and
 * only the newest value is saved and scheduled. If saving the newest value fails, `onFailed`
 * gets the last value that was saved so the screen can go back to it.
 */
export type ReminderController = {
  /** The value to show. */
  current(): ReminderSettings;
  change(patch: Partial<ReminderSettings>): void;
  /** Adopts values saved elsewhere (for example restored from a backup). */
  reset(settings: ReminderSettings): void;
  /** Saves anything still waiting (screen closing). */
  flush(): Promise<void>;
};

export function createReminderController(opts: {
  initial: ReminderSettings;
  apply: (next: ReminderSettings) => Promise<ReminderChangeResult>;
  onChange: (shown: ReminderSettings) => void;
  onSaved: (saved: ReminderSettings) => void;
  onFailed: (result: Exclude<ReminderChangeResult, 'ok'>, lastSaved: ReminderSettings) => void;
  delayMs?: number;
}): ReminderController {
  let desired = opts.initial;
  let persisted = opts.initial;
  const queue = createLatestWins<ReminderSettings, ReminderChangeResult>({
    delayMs: opts.delayMs,
    run: opts.apply,
    onSettled(value, result) {
      if (result === 'ok') {
        persisted = value;
        opts.onSaved(value);
      } else {
        desired = persisted;
        opts.onFailed(result === 'denied' ? 'denied' : 'error', persisted);
      }
    },
  });
  return {
    current: () => desired,
    change(patch) {
      desired = { ...desired, ...patch };
      opts.onChange(desired);
      queue.push(desired, { immediate: patch.enabled !== undefined });
    },
    reset(settings) {
      queue.cancel();
      desired = settings;
      persisted = settings;
      opts.onChange(settings);
    },
    flush: () => queue.flush(),
  };
}
