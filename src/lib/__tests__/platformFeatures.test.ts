import { platformFeatures } from '../platformFeatures';

describe('platformFeatures', () => {
  it.each(['ios', 'android'])('keeps every phone feature on %s', (os) => {
    expect(platformFeatures(os)).toEqual({
      isWeb: false,
      reminders: true,
      appLock: true,
      camera: true,
      webComingSoon: true,
    });
  });

  it('hides phone-only features on web', () => {
    expect(platformFeatures('web')).toEqual({
      isWeb: true,
      reminders: false,
      appLock: false,
      camera: false,
      webComingSoon: false,
    });
  });
});
