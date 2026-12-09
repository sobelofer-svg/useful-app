import { useColorScheme } from 'react-native';

import { colors, statusColors } from './tokens';

export function useTheme() {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  return { scheme, c: colors[scheme], status: statusColors[scheme] } as const;
}
