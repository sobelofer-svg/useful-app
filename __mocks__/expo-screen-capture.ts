/** Jest stand-in for the native screen-capture module. */
export const preventScreenCaptureAsync = jest.fn().mockResolvedValue(undefined);
export const allowScreenCaptureAsync = jest.fn().mockResolvedValue(undefined);
