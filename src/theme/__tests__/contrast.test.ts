import { colors, statusColors, type ColorTokens, type SessionStatus } from '../tokens';

type Rgb = [number, number, number];

const parse = (v: string): { rgb: Rgb; a: number } => {
  const hex = /^#([0-9a-f]{6})$/i.exec(v);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return { rgb: [(n >> 16) & 255, (n >> 8) & 255, n & 255], a: 1 };
  }
  const m = /^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/.exec(v);
  if (!m) throw new Error(`Unsupported color ${v}`);
  return { rgb: [Number(m[1]), Number(m[2]), Number(m[3])], a: Number(m[4]) };
};

/** Flatten a possibly translucent color over an opaque backdrop. */
const over = (fg: string, backdrop: string): Rgb => {
  const f = parse(fg);
  const b = parse(backdrop).rgb;
  return [0, 1, 2].map((i) => f.rgb[i] * f.a + b[i] * (1 - f.a)) as Rgb;
};

const lum = ([r, g, b]: Rgb) => {
  const ch = (x: number) => {
    const s = x / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
};

export const ratio = (fg: string, bg: string) => {
  const b = parse(bg).rgb;
  const l1 = lum(over(fg, bg));
  const l2 = lum(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
};

const AA_TEXT = 4.5;
const AA_UI = 3;

type Pair = [fg: keyof ColorTokens, bg: keyof ColorTokens, min: number];

// Text pairs (4.5:1) and non-text boundaries (3:1) used in the app.
const PAIRS: Pair[] = [
  ['text', 'surface', AA_TEXT],
  ['text', 'background', AA_TEXT],
  ['text', 'surfaceRaised', AA_TEXT],
  ['textSecondary', 'surface', AA_TEXT],
  ['textSecondary', 'background', AA_TEXT],
  ['textSecondary', 'primaryTint', AA_TEXT],
  ['textSecondary', 'surfaceRaised', AA_TEXT],
  ['primary', 'surface', AA_TEXT],
  ['primary', 'background', AA_TEXT],
  ['primary', 'primaryTint', AA_TEXT],
  ['textOnPrimary', 'primary', AA_TEXT],
  ['textOnPrimary', 'primaryPressed', AA_TEXT],
  // Pressed secondary button: text uses primaryPressed on the track color (A11Y-14).
  ['primaryPressed', 'track', AA_TEXT],
  ['error', 'surface', AA_TEXT],
  ['error', 'surfaceRaised', AA_TEXT],
  ['success', 'surface', AA_TEXT],
  ['warning', 'surface', AA_TEXT],
  ['onHero', 'hero', AA_TEXT],
  ['onHeroMuted', 'hero', AA_TEXT],
  // Non-text: input outlines, checkbox, unselected chips, switch off tracks.
  ['inputBorder', 'surface', AA_UI],
  ['inputBorder', 'surfaceRaised', AA_UI],
  ['inputBorder', 'background', AA_UI],
  ['focus', 'surface', AA_UI],
];

describe.each(['light', 'dark'] as const)('contrast (%s)', (scheme) => {
  const c = colors[scheme];

  it.each(PAIRS)('%s on %s is at least %s:1', (fg, bg, min) => {
    expect(ratio(c[fg], c[bg])).toBeGreaterThanOrEqual(min);
  });

  it.each(['delivered', 'partial', 'missed'] as SessionStatus[])(
    'status %s text on its badge is at least 4.5:1',
    (status) => {
      const s = statusColors[scheme][status];
      expect(ratio(s.fg, s.bg)).toBeGreaterThanOrEqual(AA_TEXT);
    },
  );

  it('keeps hairline border below the input boundary strength', () => {
    expect(ratio(c.inputBorder, c.surface)).toBeGreaterThan(ratio(c.border, c.surface));
  });
});

it('matches the known computed values for inputBorder (sanity check of the formula)', () => {
  expect(ratio(colors.light.inputBorder, '#FFFFFF')).toBeCloseTo(4.44, 1);
  expect(ratio(colors.dark.inputBorder, colors.dark.surface)).toBeCloseTo(4.26, 1);
});
