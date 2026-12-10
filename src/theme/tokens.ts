/**
 * Design tokens. Source of truth is docs/STYLE_GUIDE.md. No external deps.
 * Use via the active color scheme: const c = colors[scheme] (scheme: 'light' | 'dark').
 */

export type ColorTokens = {
  background: string;
  surface: string;
  surfaceRaised: string; // sheets, modals
  border: string; // hairlines and dividers only
  inputBorder: string; // boundaries of inputs, checkboxes, unselected chips, switch off tracks (3:1)
  text: string;
  textSecondary: string;
  textOnPrimary: string;
  primary: string;
  primaryPressed: string;
  primaryTint: string; // selected chips, icon tiles, secondary button bg
  hero: string; // solid header card background (Home child card)
  onHero: string; // text and icons on hero
  onHeroMuted: string; // secondary text on hero
  heroTile: string; // translucent avatar circle on hero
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
  background: '#F5F7F6',
  surface: '#FFFFFF',
  surfaceRaised: '#FFFFFF',
  border: '#E1E7E5',
  inputBorder: '#6B7B78',
  text: '#13201F',
  textSecondary: '#4F5D5B',
  textOnPrimary: '#FFFFFF',
  primary: '#0F766E',
  primaryPressed: '#0B5E58',
  primaryTint: '#E0F2EF',
  hero: '#0F766E',
  onHero: '#FFFFFF',
  onHeroMuted: 'rgba(255, 255, 255, 0.88)',
  heroTile: 'rgba(255, 255, 255, 0.22)',
  track: '#E2E8E6',
  disabledBg: '#E2E8E6',
  disabledText: '#667573',
  focus: '#0F766E',
  overlay: 'rgba(10, 18, 28, 0.45)',
  success: '#17694E',
  warning: '#7A4E00',
  error: '#B3261E',
};

const dark: ColorTokens = {
  background: '#0C1413',
  surface: '#15201F',
  surfaceRaised: '#1B2928',
  border: '#2A3A38',
  inputBorder: '#6F8582',
  text: '#E8F1EF',
  textSecondary: '#A5B7B4',
  textOnPrimary: '#04211E',
  primary: '#4FD1C1',
  primaryPressed: '#7ADDD1',
  primaryTint: '#12312E',
  hero: '#134E4A',
  onHero: '#FFFFFF',
  onHeroMuted: 'rgba(255, 255, 255, 0.85)',
  heroTile: 'rgba(255, 255, 255, 0.18)',
  track: '#263533',
  disabledBg: '#223130',
  disabledText: '#8AA09D',
  focus: '#4FD1C1',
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
  lg: 20, // cards, grouped lists
  xl: 24, // modal sheet top corners
  pill: 999,
} as const;

/** Minimum interactive size (iOS HIG 44pt; Material 48dp on Android). */
export const touchTarget = { min: 44, android: 48 } as const;

type TextStyleToken = {
  fontSize: number;
  lineHeight: number;
  fontWeight: '400' | '500' | '600' | '700' | '800';
  letterSpacing?: number;
};

/**
 * System fonts only (San Francisco on iOS, Roboto on Android): omit fontFamily.
 * Sizes follow the iOS text styles at default size; keep allowFontScaling on
 * (default) and cap with maxFontSizeMultiplier where noted in the style guide.
 */
export const typography = {
  largeTitle: { fontSize: 32, lineHeight: 40, fontWeight: '800', letterSpacing: -0.4 },
  title1: { fontSize: 30, lineHeight: 36, fontWeight: '800', letterSpacing: -0.3 },
  title2: { fontSize: 22, lineHeight: 28, fontWeight: '700', letterSpacing: -0.2 },
  headline: { fontSize: 18, lineHeight: 24, fontWeight: '700' },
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
    shadowColor: '#0A1F1D',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  button: {
    shadowColor: '#0F766E',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.22,
    shadowRadius: 6,
    elevation: 2,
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
