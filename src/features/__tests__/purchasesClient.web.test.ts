jest.mock('react-native-purchases', () => {
  throw new Error('react-native-purchases must not be loaded on web');
});

const load = async (unlocked: boolean) => {
  jest.resetModules();
  jest.doMock('@/config', () => ({ WEB_PREVIEW_UNLOCKED: unlocked }));
  const mod = jest.requireActual<typeof import('../purchasesClient.web')>('../purchasesClient.web');
  return mod.createPurchasesClient('web', false);
};

describe('createPurchasesClient (web)', () => {
  it('unlocks paid features when the preview flag is on', async () => {
    const client = await load(true);
    expect(client.mode).toBe('web');
    expect((await client.getInfo()).isPro).toBe(true);
    expect((await client.restore()).isPro).toBe(true);
  });

  it('is on the free plan when the preview flag is off', async () => {
    const client = await load(false);
    expect((await client.getInfo()).isPro).toBe(false);
  });

  it('offers no plans and cannot purchase', async () => {
    const client = await load(true);
    expect(await client.getPlans()).toEqual([]);
    expect((await client.purchase('x')).outcome).toBe('error');
    expect(() => client.onChange(() => {})()).not.toThrow();
  });
});
