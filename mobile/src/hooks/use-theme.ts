import { useColorScheme } from 'react-native';

import { Palette, ThemeColors } from '@/theme/tokens';

export function useTheme(): ThemeColors {
  const scheme = useColorScheme();
  return scheme === 'dark' ? Palette.dark : Palette.light;
}
