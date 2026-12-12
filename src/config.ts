/** App-wide constants that are not secrets. */

// NOTE: the privacy and terms pages are drafts pending lawyer review. Do not submit to the App Store
// until the reviewed text is published at these URLs.
export const PRIVACY_POLICY_URL = 'https://iep-minutes.netlify.app/privacy/';
export const TERMS_URL = 'https://iep-minutes.netlify.app/terms/';

/**
 * RevenueCat public SDK keys (safe to ship in the app). Expo inlines `process.env.EXPO_PUBLIC_*`
 * at build time, so each variable must be read by its full name. Empty when not set: the app then
 * runs without purchases (dev mode in development, free plan in a release build).
 */
export const REVENUECAT_IOS_KEY = process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY ?? '';
export const REVENUECAT_ANDROID_KEY = process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY ?? '';

/** RevenueCat entitlement that unlocks the paid plan. Create it with exactly this identifier. */
export const ENTITLEMENT_ID = 'pro';
/** Offering to show on the paywall when none is marked "current" in RevenueCat. */
export const FALLBACK_OFFERING_ID = 'default';

/** Where to manage a subscription when RevenueCat does not return a management URL. */
export const MANAGE_SUBSCRIPTION_URL = {
  ios: 'https://apps.apple.com/account/subscriptions',
  android: 'https://play.google.com/store/account/subscriptions',
} as const;

/**
 * Web preview only (pending the owner's decision on paid features on web). When true, the web
 * build treats every paid feature as unlocked and its paywall shows no purchase buttons. Set to
 * false to give web the free plan instead. Phones never read this flag.
 */
export const WEB_PREVIEW_UNLOCKED = true;
