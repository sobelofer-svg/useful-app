/**
 * Paid-feature gates and the shapes shared by the purchases layer and the screens.
 * Logging, viewing records, the on-screen report and backup import are never gated.
 */

/** Free plan: one active service. */
export const FREE_SERVICE_LIMIT = 1;

export const canAddService = (isPro: boolean, activeServiceCount: number): boolean =>
  isPro || activeServiceCount < FREE_SERVICE_LIMIT;

/**
 * True once the plan status is known: the first store answer arrived, or a cached paid status is
 * in use. Until then gates show a short "checking" state instead of the paywall.
 */
export const planKnown = (e: { loaded: boolean; isPro: boolean }): boolean => e.loaded || e.isPro;

export const canExportPdf = (isPro: boolean): boolean => isPro;

export const canExportBackup = (isPro: boolean): boolean => isPro;

/** Why the paywall was opened; used only to show a neutral one-line explanation. */
export type PaywallReason = 'services' | 'pdf' | 'backup';

export const PAYWALL_REASON_TEXT: Record<PaywallReason, string> = {
  services: 'The free plan includes one service. More services are part of the paid plan.',
  pdf: 'PDF export is part of the paid plan.',
  backup: 'Exporting a backup file is part of the paid plan.',
};

export type ProInfo = {
  isPro: boolean;
  willRenew: boolean;
  /** ISO date the current period ends, if known. */
  expiresAt: string | null;
  managementUrl: string | null;
};

export const FREE_INFO: ProInfo = {
  isPro: false,
  willRenew: false,
  expiresAt: null,
  managementUrl: null,
};

/** One purchasable plan. The price text comes from the store through RevenueCat, never from us. */
export type PlanOption = {
  id: string;
  kind: 'monthly' | 'annual';
  priceString: string;
};

export type PurchaseOutcome = 'purchased' | 'cancelled' | 'pending' | 'error';
export type RestoreOutcome = 'restored' | 'none' | 'error';

/** 'live' = RevenueCat is running; 'web' = browser build, no purchases; 'dev' = no key in a development build; 'unavailable' = no key or failed to start. */
export type PurchasesMode = 'live' | 'web' | 'dev' | 'unavailable';

export type PurchasesClient = {
  mode: PurchasesMode;
  getInfo(): Promise<ProInfo>;
  getPlans(): Promise<PlanOption[]>;
  purchase(planId: string): Promise<{ outcome: PurchaseOutcome; info?: ProInfo }>;
  restore(): Promise<ProInfo>;
  /** Subscribes to changes (renewal, expiry, purchase elsewhere). Returns an unsubscribe function. */
  onChange(listener: (info: ProInfo) => void): () => void;
  /** Dev mode only: pretend to be subscribed. */
  setDevPro?(value: boolean): ProInfo;
};
