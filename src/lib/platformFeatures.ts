/** Which phone-only features exist on a platform. Pure so it is easy to test. */
export type PlatformFeatures = {
  isWeb: boolean;
  /** Weekly local notification and its Home nudge. Phones only. */
  reminders: boolean;
  /** Face ID / fingerprint lock. Phones only. */
  appLock: boolean;
  /** "Take photo" with the device camera. Phones only. */
  camera: boolean;
  /** The "web version coming soon" card, shown only where the web version is not already open. */
  webComingSoon: boolean;
  /** Where the data lives, for messages: "on this phone" or "in this browser". */
  dataPlace: 'on this phone' | 'in this browser';
};

export function platformFeatures(os: string): PlatformFeatures {
  const web = os === 'web';
  return {
    isWeb: web,
    reminders: !web,
    appLock: !web,
    camera: !web,
    webComingSoon: !web,
    dataPlace: web ? 'in this browser' : 'on this phone',
  };
}
