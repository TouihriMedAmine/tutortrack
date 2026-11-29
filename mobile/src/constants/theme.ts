/**
 * Backwards-compatible re-export of the Apple design tokens.
 * New code should import from `@/theme/tokens`.
 */

export {
  Palette,
  Typography,
  Radius,
  Spacing,
  ContinuousCurve,
  FontFamily,
  font,
  toneColors,
} from '@/theme/tokens';

export type { ThemeColors, PaletteName, TypographyVariant, StatusTone } from '@/theme/tokens';

import { Platform } from 'react-native';

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
