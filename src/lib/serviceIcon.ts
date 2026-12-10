import type { Ionicons } from '@expo/vector-icons';

export type IconName = keyof typeof Ionicons.glyphMap;

const RULES: readonly { pattern: RegExp; icon: IconName }[] = [
  { pattern: /speech|language/i, icon: 'chatbubbles-outline' },
  { pattern: /occupational|\bot\b/i, icon: 'hand-left-outline' },
  { pattern: /physical|\bpt\b/i, icon: 'walk-outline' },
  { pattern: /counsel|social|emotional/i, icon: 'heart-outline' },
  { pattern: /reading|academic|math|instruction/i, icon: 'book-outline' },
  { pattern: /behaviou?r/i, icon: 'happy-outline' },
];

/** Picks a decorative icon for a service from keywords in its name. */
export function serviceIconName(serviceName: string): IconName {
  return RULES.find((r) => r.pattern.test(serviceName))?.icon ?? 'school-outline';
}
