/**
 * Paid-feature gates. Stub until the RevenueCat paywall (plan task 14): PDF export is allowed
 * for everyone for now. Logging is never gated.
 */
export function canExportPdf(): boolean {
  return true;
}
