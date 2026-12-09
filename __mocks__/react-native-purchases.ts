/** Jest stand-in for the native RevenueCat SDK: no native module, no network. */
const Purchases = {
  configure: jest.fn(),
  getCustomerInfo: jest.fn(),
  getOfferings: jest.fn(),
  purchasePackage: jest.fn(),
  restorePurchases: jest.fn(),
  addCustomerInfoUpdateListener: jest.fn(),
  removeCustomerInfoUpdateListener: jest.fn(),
};

export default Purchases;
export const PACKAGE_TYPE = {
  MONTHLY: 'MONTHLY',
  ANNUAL: 'ANNUAL',
  WEEKLY: 'WEEKLY',
  CUSTOM: 'CUSTOM',
};
export const PURCHASES_ERROR_CODE = { PAYMENT_PENDING_ERROR: '20', PURCHASE_CANCELLED_ERROR: '1' };
export const DEVICE_IDENTIFIER_COLLECTION_MODE = { FUNCTIONAL: 'FUNCTIONAL' };
