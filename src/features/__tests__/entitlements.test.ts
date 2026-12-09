import {
  canAddService,
  canExportBackup,
  canExportPdf,
  FREE_SERVICE_LIMIT,
  planKnown,
} from '../entitlements';
import { manageUrl, planPriceLine, renewalText, statusText } from '../subscriptionText';

describe('gates', () => {
  it('allows one active service on the free plan and any number when paid', () => {
    expect(FREE_SERVICE_LIMIT).toBe(1);
    expect(canAddService(false, 0)).toBe(true);
    expect(canAddService(false, 1)).toBe(false);
    expect(canAddService(false, 5)).toBe(false);
    expect(canAddService(true, 5)).toBe(true);
  });
  it('gates PDF and backup export on the paid plan', () => {
    expect(canExportPdf(false)).toBe(false);
    expect(canExportPdf(true)).toBe(true);
    expect(canExportBackup(false)).toBe(false);
    expect(canExportBackup(true)).toBe(true);
  });
});

describe('subscription text', () => {
  const free = { isPro: false, willRenew: false, expiresAt: null, managementUrl: null };
  it('describes status', () => {
    expect(statusText(free)).toBe('Free plan');
    expect(statusText({ ...free, isPro: true })).toBe('Paid plan');
    expect(
      statusText({ ...free, isPro: true, willRenew: true, expiresAt: '2027-01-05T12:00:00Z' }),
    ).toMatch(/^Paid plan, renews .*2027/);
    expect(statusText({ ...free, isPro: true, expiresAt: '2027-01-05T12:00:00Z' })).toMatch(/ends/);
    expect(statusText({ ...free, isPro: true, expiresAt: 'garbage' })).toBe('Paid plan');
  });
  it('uses the management URL, falling back per platform', () => {
    expect(manageUrl({ ...free, managementUrl: 'https://x.test/m' }, 'ios')).toBe(
      'https://x.test/m',
    );
    expect(manageUrl(free, 'ios')).toContain('apps.apple.com');
    expect(manageUrl(free, 'android')).toContain('play.google.com');
  });
  it('states price, period and auto-renew per store', () => {
    expect(planPriceLine({ id: 'a', kind: 'annual', priceString: '$59.00' })).toBe(
      '$59.00 per year',
    );
    expect(renewalText('ios')).toMatch(/Apple ID.*renews automatically.*24 hours/s);
    expect(renewalText('android')).toMatch(/Google Play.*renews automatically.*24 hours/s);
  });
});

describe('planKnown', () => {
  it('is false only while loading with no cached paid status', () => {
    expect(planKnown({ loaded: false, isPro: false })).toBe(false);
    expect(planKnown({ loaded: false, isPro: true })).toBe(true);
    expect(planKnown({ loaded: true, isPro: false })).toBe(true);
  });
});
