import type { Repositories } from '@/db/repositories';

// Kept apart from reminders.ts so Home does not load expo-notifications.

/**
 * Whether Home should suggest the weekly reminder: only after something has been logged, while
 * the reminder is off, and until the parent closes the suggestion once.
 */
export function shouldSuggestReminder(repos: Repositories, hasLoggedAnything: boolean): boolean {
  if (!hasLoggedAnything) return false;
  if (repos.setting.get('reminderNudgeDismissed') === 'true') return false;
  return repos.setting.get('reminderEnabled') !== 'true';
}

export function dismissReminderSuggestion(repos: Repositories): void {
  repos.setting.set('reminderNudgeDismissed', 'true');
}
