import Purchases, {
  DEVICE_IDENTIFIER_COLLECTION_MODE,
  PACKAGE_TYPE,
  PURCHASES_ERROR_CODE,
  type CustomerInfo,
  type PurchasesOfferings,
  type PurchasesPackage,
} from 'react-native-purchases';

import {
  ENTITLEMENT_ID,
  FALLBACK_OFFERING_ID,
  REVENUECAT_ANDROID_KEY,
  REVENUECAT_IOS_KEY,
} from '@/config';

import { FREE_INFO, type PlanOption, type ProInfo, type PurchasesClient } from './entitlements';

/**
 * The only file that talks to RevenueCat. Privacy rules: anonymous app user id (we never pass
 * one, never call logIn, never set attributes), no diagnostics, and no app content or child data
 * is ever passed to the SDK.
 */

export const keyForPlatform = (os: string): string =>
  os === 'ios' ? REVENUECAT_IOS_KEY : os === 'android' ? REVENUECAT_ANDROID_KEY : '';

export function toProInfo(info: CustomerInfo): ProInfo {
  const entitlement = info.entitlements.active[ENTITLEMENT_ID];
  return {
    isPro: !!entitlement,
    willRenew: !!entitlement?.willRenew,
    expiresAt: entitlement?.expirationDate ?? null,
    managementUrl: info.managementURL ?? null,
  };
}

/** Monthly and annual packages of the current (or fallback) offering. Other package types are ignored. */
export function pickPackages(
  offerings: PurchasesOfferings,
): { option: PlanOption; pkg: PurchasesPackage }[] {
  const offering = offerings.current ?? offerings.all[FALLBACK_OFFERING_ID];
  if (!offering) return [];
  const out: { option: PlanOption; pkg: PurchasesPackage }[] = [];
  for (const pkg of offering.availablePackages) {
    const kind =
      pkg.packageType === PACKAGE_TYPE.MONTHLY
        ? 'monthly'
        : pkg.packageType === PACKAGE_TYPE.ANNUAL
          ? 'annual'
          : null;
    if (!kind || !pkg.product.priceString) continue;
    out.push({ option: { id: pkg.identifier, kind, priceString: pkg.product.priceString }, pkg });
  }
  // Monthly first, then annual.
  return out.sort((a, b) =>
    a.option.kind === b.option.kind ? 0 : a.option.kind === 'monthly' ? -1 : 1,
  );
}

const errorCode = (e: unknown): unknown => (e as { code?: unknown } | null)?.code;

function createLiveClient(apiKey: string): PurchasesClient {
  Purchases.configure({
    apiKey,
    // Anonymous: no appUserID is given, so RevenueCat generates a random one.
    diagnosticsEnabled: false,
    // Keep identifiers to the minimum the store receipts need; nothing for advertising.
    deviceIdentifierCollectionMode: DEVICE_IDENTIFIER_COLLECTION_MODE.FUNCTIONAL,
  });
  let packages = new Map<string, PurchasesPackage>();

  const loadPackages = async () => {
    const picked = pickPackages(await Purchases.getOfferings());
    packages = new Map(picked.map((p) => [p.option.id, p.pkg]));
    return picked.map((p) => p.option);
  };

  return {
    mode: 'live',
    async getInfo() {
      return toProInfo(await Purchases.getCustomerInfo());
    },
    getPlans: loadPackages,
    async purchase(planId) {
      if (!packages.has(planId)) await loadPackages();
      const pkg = packages.get(planId);
      if (!pkg) return { outcome: 'error' };
      try {
        const result = await Purchases.purchasePackage(pkg);
        const info = toProInfo(result.customerInfo);
        return { outcome: info.isPro ? 'purchased' : 'error', info };
      } catch (e) {
        if ((e as { userCancelled?: boolean } | null)?.userCancelled)
          return { outcome: 'cancelled' };
        if (errorCode(e) === PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR)
          return { outcome: 'pending' };
        return { outcome: 'error' };
      }
    },
    async restore() {
      return toProInfo(await Purchases.restorePurchases());
    },
    onChange(listener) {
      const wrapped = (info: CustomerInfo) => listener(toProInfo(info));
      Purchases.addCustomerInfoUpdateListener(wrapped);
      return () => {
        Purchases.removeCustomerInfoUpdateListener(wrapped);
      };
    },
  };
}

/** Development without a RevenueCat key: entitlement is a local toggle, no purchases are possible. */
function createDevClient(): PurchasesClient {
  let devPro = false;
  const listeners = new Set<(i: ProInfo) => void>();
  const info = (): ProInfo => ({ ...FREE_INFO, isPro: devPro });
  return {
    mode: 'dev',
    getInfo: async () => info(),
    getPlans: async () => [],
    purchase: async () => ({ outcome: 'error' }),
    restore: async () => info(),
    onChange(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setDevPro(value) {
      devPro = value;
      listeners.forEach((l) => l(info()));
      return info();
    },
  };
}

/** No key in a release build, or the SDK failed to start: everyone is on the free plan. */
function createUnavailableClient(): PurchasesClient {
  return {
    mode: 'unavailable',
    getInfo: async () => FREE_INFO,
    getPlans: async () => [],
    purchase: async () => ({ outcome: 'error' }),
    restore: async () => FREE_INFO,
    onChange: () => () => {},
  };
}

/** Picks the client for this build. Never throws. */
export function createPurchasesClient(
  os: string,
  isDev: boolean = typeof __DEV__ !== 'undefined' && __DEV__,
): PurchasesClient {
  const key = keyForPlatform(os);
  if (!key) return isDev ? createDevClient() : createUnavailableClient();
  try {
    return createLiveClient(key);
  } catch {
    return createUnavailableClient();
  }
}
