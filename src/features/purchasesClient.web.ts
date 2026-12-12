import { WEB_PREVIEW_UNLOCKED } from '@/config';

import { FREE_INFO, type ProInfo, type PurchasesClient } from './entitlements';

/**
 * Web build of the purchases client. react-native-purchases is never imported here, so it is not
 * bundled for the browser. There is nothing to buy on web: with WEB_PREVIEW_UNLOCKED every paid
 * feature is available, otherwise web is on the free plan. Plans are bought in the phone app.
 */
export function createPurchasesClient(_os?: string, _isDev?: boolean): PurchasesClient {
  const info: ProInfo = { ...FREE_INFO, isPro: WEB_PREVIEW_UNLOCKED };
  return {
    mode: 'web',
    getInfo: async () => info,
    getPlans: async () => [],
    purchase: async () => ({ outcome: 'error' }),
    restore: async () => info,
    onChange: () => () => {},
  };
}
