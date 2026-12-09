/**
 * Design tokens. Source of truth is docs/STYLE_GUIDE.md. No external deps.
 * Use via the active color scheme: const c = colors[scheme] (scheme: 'light' | 'dark').
 */

export type ColorTokens = {
  background: string;
  surface: string;
  surfaceRaised: string; // sheets, modals
  border: string;
  text: string;
  textSecondary: string;
  textOnPrimary: string;
  primary: string;
  primaryPressed: string;
  primaryTint: string; // selected chips, progress track accent
  track: string; // progress bar track
  disabledBg: string;
  disabledText: string;
  focus: string;
  overlay: string;
  success: string;
  warning: string;
  error: string; // form validation and destructive actions only, never for session status
};

const light: ColorTokens = {
  background: '#F6F7F9',
  surface: '#FFFFFF',
  surfaceRaised: '#FFFFFF',
  border: '#D9DEE5',
  text: '#14202B',
  textSecondary: '#4A5866',
  textOnPrimary: '#FFFFFF',
  primary: '#1B5FCC',
  primaryPressed: '#154CA3',
  primaryTint: '#E5EEFB',
  track: '#E3E8EF',
  disabledBg: '#E3E8EF',
  disabledText: '#6B7785',
  focus: '#1B5FCC',
  overlay: 'rgba(10, 18, 28, 0.45)',
  success: '#17694E',
  warning: '#7A4E00',
  error: '#B3261E',
};

const dark: ColorTokens = {
  background: '#0E141B',
  surface: '#17202A',
  surfaceRaised: '#1E2935',
  border: '#2E3B49',
  text: '#EAF0F6',
  textSecondary: '#A9B6C4',
  textOnPrimary: '#0B1B33',
  primary: '#6AA3FF',
  primaryPressed: '#8AB8FF',
  primaryTint: '#1A2B45',
  track: '#2A3644',
  disabledBg: '#243040',
  disabledText: '#8393A5',
  focus: '#8AB8FF',
  overlay: 'rgba(0, 0, 0, 0.6)',
  success: '#7FD1AE',
  warning: '#F0C36D',
  error: '#FF9C94',
};

export const colors = { light, dark } as const;

export type SessionStatus = 'delivered' | 'partial' | 'missed';

export type StatusColor = {
  fg: string; // text/icon
  bg: string; // badge/pill background
  bar: string; // progress bar fill / dot
  label: string; // neutral wording; always show label + icon, never color alone
  icon: string; // Ionicons-style name (outline family)
};

/** Neutral by design: no red. "Missed" is slate, not alarm. */
export const statusColors: Record<'light' | 'dark', Record<SessionStatus, StatusColor>> = {
  light: {
    delivered: {
      fg: '#17694E',
      bg: '#E1F2EA',
      bar: '#2E8F6B',
      label: 'Delivered',
      icon: 'checkmark-circle-outline',
    },
    partial: {
      fg: '#7A4E00',
      bg: '#FBF0DA',
      bar: '#C98A12',
      label: 'Partial',
      icon: 'contrast-outline',
    },
    missed: {
      fg: '#46536B',
      bg: '#E8EBF1',
      bar: '#7C889C',
      label: 'Missed',
      icon: 'remove-circle-outline',
    },
  },
  dark: {
    delivered: {
      fg: '#7FD1AE',
      bg: '#12332A',
      bar: '#4FB38A',
      label: 'Delivered',
      icon: 'checkmark-circle-outline',
    },
    partial: {
      fg: '#F0C36D',
      bg: '#3A2D10',
      bar: '#D9A441',
      label: 'Partial',
      icon: 'contrast-outline',
    },
    missed: {
      fg: '#B4BFD3',
      bg: '#28303F',
      bar: '#8794AA',
      label: 'Missed',
      icon: 'remove-circle-outline',
    },
  },
};

/** 4-pt grid; screen padding 16, card padding 16, section gap 24. */
export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

export const radii = {
  sm: 8, // chips, badges, inputs inner elements
  md: 12, // buttons, inputs
  lg: 16, // cards
  xl: 24, // modal sheet top corners
  pill: 999,
} as const;

/** Minimum interactive size (iOS HIG 44pt; Material 48dp on Android). */
export const touchTarget = { min: 44, android: 48 } as const;

type TextStyleToken = {
  fontSize: number;
  lineHeight: number;
  fontWeight: '400' | '500' | '600' | '700';
  letterSpacing?: number;
};

/**
 * System fonts only (San Francisco on iOS, Roboto on Android): omit fontFamily.
 * Sizes follow the iOS text styles at default size; keep allowFontScaling on
 * (default) and cap with maxFontSizeMultiplier where noted in the style guide.
 */
export const typography = {
  largeTitle: { fontSize: 32, lineHeight: 40, fontWeight: '700', letterSpacing: 0.2 },
  title1: { fontSize: 28, lineHeight: 34, fontWeight: '700' },
  title2: { fontSize: 22, lineHeight: 28, fontWeight: '600' },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
  body: { fontSize: 17, lineHeight: 24, fontWeight: '400' },
  callout: { fontSize: 16, lineHeight: 22, fontWeight: '400' },
  subhead: { fontSize: 15, lineHeight: 20, fontWeight: '400' },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '500' },
  button: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
} as const satisfies Record<string, TextStyleToken>;

export const elevation = {
  none: { shadowOpacity: 0, elevation: 0 },
  card: {
    shadowColor: '#0A121C',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 1,
  },
  sheet: {
    shadowColor: '#0A121C',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 8,
  },
} as const;

export const motion = { fast: 120, base: 200, slow: 300 } as const;

export const theme = {
  colors,
  statusColors,
  spacing,
  radii,
  typography,
  elevation,
  touchTarget,
  motion,
} as const;
