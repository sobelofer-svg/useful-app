import { createContext, useContext } from 'react';

import type {
  PlanOption,
  ProInfo,
  PurchaseOutcome,
  PurchasesMode,
  RestoreOutcome,
} from './entitlements';

export type PlansState =
  { status: 'idle' | 'loading' } | { status: 'ready'; plans: PlanOption[] } | { status: 'error' };

export type EntitlementsValue = {
  mode: PurchasesMode;
  /** False until the first status read finishes (or fails); gates show a short loading state, see `planKnown`. */
  loaded: boolean;
  info: ProInfo;
  isPro: boolean;
  plans: PlansState;
  loadPlans(): Promise<void>;
  purchase(planId: string): Promise<PurchaseOutcome>;
  restore(): Promise<RestoreOutcome>;
  /** Development mode only (no RevenueCat key): pretend to be subscribed. */
  setDevPro(value: boolean): void;
};

export const EntitlementsContext = createContext<EntitlementsValue | null>(null);

export function useEntitlements(): EntitlementsValue {
  const value = useContext(EntitlementsContext);
  if (!value) throw new Error('useEntitlements must be used inside <EntitlementsProvider>');
  return value;
}
