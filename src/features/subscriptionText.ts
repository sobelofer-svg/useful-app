import { Platform } from 'react-native';

import { MANAGE_SUBSCRIPTION_URL } from '@/config';

import type { PlanOption, ProInfo } from './entitlements';

export const planLabel = (kind: PlanOption['kind']) => (kind === 'monthly' ? 'Monthly' : 'Yearly');
export const planPeriod = (kind: PlanOption['kind']) => (kind === 'monthly' ? 'month' : 'year');

/** For example "$7.99 per month". The price text is the store's own. */
export const planPriceLine = (p: PlanOption) => `${p.priceString} per ${planPeriod(p.kind)}`;

/** Auto-renew terms the App Store and Google Play expect to see next to the price. */
export function renewalText(os: string = Platform.OS): string {
  const account = os === 'android' ? 'Google Play account' : 'Apple ID account';
  const where =
    os === 'android' ? 'Google Play subscription settings' : 'App Store account settings';
  return (
    `Payment is charged to your ${account} when you confirm the purchase. ` +
    'The subscription renews automatically for the same price and length unless it is cancelled at least 24 hours before the end of the current period. ' +
    `You can manage or cancel it at any time in your ${where}.`
  );
}

export function manageUrl(info: ProInfo, os: string = Platform.OS): string {
  return (
    info.managementUrl ??
    (os === 'android' ? MANAGE_SUBSCRIPTION_URL.android : MANAGE_SUBSCRIPTION_URL.ios)
  );
}

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

/** Short status for Settings, for example "Paid plan, renews Jan 5, 2027". */
export function statusText(info: ProInfo): string {
  if (!info.isPro) return 'Free plan';
  if (!info.expiresAt || Number.isNaN(Date.parse(info.expiresAt))) return 'Paid plan';
  return info.willRenew
    ? `Paid plan, renews ${formatDate(info.expiresAt)}`
    : `Paid plan, ends ${formatDate(info.expiresAt)}`;
}
