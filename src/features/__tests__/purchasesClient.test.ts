import Purchases, { PACKAGE_TYPE, PURCHASES_ERROR_CODE } from 'react-native-purchases';

import { createPurchasesClient, keyForPlatform, pickPackages, toProInfo } from '../purchasesClient';

jest.mock('@/config', () => ({
  ...jest.requireActual('@/config'),
  REVENUECAT_IOS_KEY: 'appl_test_key',
  REVENUECAT_ANDROID_KEY: '',
}));

const P = jest.mocked(Purchases);

const customerInfo = (active: boolean, extra: Record<string, unknown> = {}) =>
  ({
    entitlements: {
      active: active
        ? { pro: { willRenew: true, expirationDate: '2027-01-05T00:00:00Z', ...extra } }
        : {},
    },
    managementURL: 'https://apps.apple.com/account/subscriptions',
  }) as never;

const pkg = (id: string, packageType: string, priceString: string) =>
  ({ identifier: id, packageType, product: { priceString } }) as never;

beforeEach(() => jest.clearAllMocks());

describe('toProInfo', () => {
  it('reads the pro entitlement', () => {
    expect(toProInfo(customerInfo(true))).toEqual({
      isPro: true,
      willRenew: true,
      expiresAt: '2027-01-05T00:00:00Z',
      managementUrl: 'https://apps.apple.com/account/subscriptions',
    });
  });
  it('is free without the entitlement', () => {
    expect(toProInfo(customerInfo(false)).isPro).toBe(false);
  });
  it('ignores other entitlements', () => {
    const info = { entitlements: { active: { other: {} } }, managementURL: null } as never;
    expect(toProInfo(info)).toEqual({
      isPro: false,
      willRenew: false,
      expiresAt: null,
      managementUrl: null,
    });
  });
});

describe('pickPackages', () => {
  const offering = {
    availablePackages: [
      pkg('$rc_annual', PACKAGE_TYPE.ANNUAL, '$59.00'),
      pkg('$rc_weekly', PACKAGE_TYPE.WEEKLY, '$2.00'),
      pkg('$rc_monthly', PACKAGE_TYPE.MONTHLY, '$7.99'),
      pkg('$rc_empty', PACKAGE_TYPE.MONTHLY, ''),
    ],
  };
  it('keeps monthly and annual, monthly first, with store prices', () => {
    const out = pickPackages({ current: offering, all: {} } as never);
    expect(out.map((p) => p.option)).toEqual([
      { id: '$rc_monthly', kind: 'monthly', priceString: '$7.99' },
      { id: '$rc_annual', kind: 'annual', priceString: '$59.00' },
    ]);
  });
  it('falls back to the default offering, and returns nothing when there is none', () => {
    expect(pickPackages({ current: null, all: { default: offering } } as never)).toHaveLength(2);
    expect(pickPackages({ current: null, all: {} } as never)).toEqual([]);
  });
});

describe('createPurchasesClient', () => {
  it('maps platform keys', () => {
    expect(keyForPlatform('ios')).toBe('appl_test_key');
    expect(keyForPlatform('android')).toBe('');
    expect(keyForPlatform('web')).toBe('');
  });

  it('configures RevenueCat anonymously, without diagnostics or attributes', () => {
    const client = createPurchasesClient('ios', false);
    expect(client.mode).toBe('live');
    expect(P.configure).toHaveBeenCalledTimes(1);
    const config = P.configure.mock.calls[0][0] as unknown as Record<string, unknown>;
    expect(config.apiKey).toBe('appl_test_key');
    expect('appUserID' in config).toBe(false);
    expect(config.diagnosticsEnabled).toBe(false);
  });

  it('runs in dev mode without a key in development, with a local toggle', async () => {
    const client = createPurchasesClient('android', true);
    expect(client.mode).toBe('dev');
    expect(P.configure).not.toHaveBeenCalled();
    expect((await client.getInfo()).isPro).toBe(false);
    const seen: boolean[] = [];
    client.onChange((i) => seen.push(i.isPro));
    expect(client.setDevPro?.(true).isPro).toBe(true);
    expect((await client.getInfo()).isPro).toBe(true);
    expect(seen).toEqual([true]);
    expect(await client.getPlans()).toEqual([]);
    expect((await client.purchase('x')).outcome).toBe('error');
  });

  it('is unavailable (free plan, never pro) without a key in a release build', async () => {
    const client = createPurchasesClient('android', false);
    expect(client.mode).toBe('unavailable');
    expect(client.setDevPro).toBeUndefined();
    expect((await client.getInfo()).isPro).toBe(false);
    expect((await client.restore()).isPro).toBe(false);
  });

  it('does not crash when the SDK fails to start', () => {
    P.configure.mockImplementationOnce(() => {
      throw new Error('native module missing');
    });
    expect(createPurchasesClient('ios', false).mode).toBe('unavailable');
  });

  describe('live client', () => {
    const live = () => createPurchasesClient('ios', false);
    const offerings = {
      current: {
        availablePackages: [pkg('$rc_monthly', PACKAGE_TYPE.MONTHLY, '$7.99')],
      },
      all: {},
    } as never;

    it('reads customer info and offerings', async () => {
      P.getCustomerInfo.mockResolvedValue(customerInfo(true));
      P.getOfferings.mockResolvedValue(offerings);
      const client = live();
      expect((await client.getInfo()).isPro).toBe(true);
      expect(await client.getPlans()).toEqual([
        { id: '$rc_monthly', kind: 'monthly', priceString: '$7.99' },
      ]);
    });

    it('purchases a plan and returns the new status', async () => {
      P.getOfferings.mockResolvedValue(offerings);
      P.purchasePackage.mockResolvedValue({ customerInfo: customerInfo(true) } as never);
      const result = await live().purchase('$rc_monthly');
      expect(result.outcome).toBe('purchased');
      expect(result.info?.isPro).toBe(true);
      expect(P.purchasePackage).toHaveBeenCalledWith(
        expect.objectContaining({ identifier: '$rc_monthly' }),
      );
    });

    it('maps cancelled, pending and failed purchases', async () => {
      P.getOfferings.mockResolvedValue(offerings);
      const client = live();
      await client.getPlans();
      P.purchasePackage.mockRejectedValueOnce({ userCancelled: true });
      expect((await client.purchase('$rc_monthly')).outcome).toBe('cancelled');
      P.purchasePackage.mockRejectedValueOnce({ code: PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR });
      expect((await client.purchase('$rc_monthly')).outcome).toBe('pending');
      P.purchasePackage.mockRejectedValueOnce(new Error('network'));
      expect((await client.purchase('$rc_monthly')).outcome).toBe('error');
      expect((await client.purchase('unknown')).outcome).toBe('error');
    });

    it('treats a purchase that does not unlock the entitlement as an error', async () => {
      P.getOfferings.mockResolvedValue(offerings);
      P.purchasePackage.mockResolvedValue({ customerInfo: customerInfo(false) } as never);
      expect((await live().purchase('$rc_monthly')).outcome).toBe('error');
    });

    it('restores purchases', async () => {
      P.restorePurchases.mockResolvedValue(customerInfo(true));
      expect((await live().restore()).isPro).toBe(true);
    });

    it('subscribes to and unsubscribes from status updates', () => {
      const listener = jest.fn();
      const off = live().onChange(listener);
      const registered = P.addCustomerInfoUpdateListener.mock.calls[0][0];
      registered(customerInfo(true));
      expect(listener).toHaveBeenCalledWith(expect.objectContaining({ isPro: true }));
      off();
      expect(P.removeCustomerInfoUpdateListener).toHaveBeenCalledWith(registered);
    });
  });
});
