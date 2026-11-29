/**
 * Apple design tokens — derived from the local `design` skill
 * (Apple Human Interface Guidelines, iOS 26 "Liquid Glass" material language).
 *
 * Colours mirror the iOS system palette (light + dark), typography mirrors the
 * SF text styles with their native tracking values, and radii follow Apple's
 * continuous-corner language.
 */

import { Platform, TextStyle } from 'react-native';

export const Palette = {
  light: {
    background: '#F2F2F7',
    backgroundElevated: '#FFFFFF',
    backgroundSunken: '#E9E9EE',
    label: '#000000',
    secondaryLabel: 'rgba(60,60,67,0.60)',
    tertiaryLabel: 'rgba(60,60,67,0.30)',
    separator: 'rgba(60,60,67,0.29)',
    opaqueSeparator: '#C6C6C8',
    fill: 'rgba(120,120,128,0.20)',
    fillSecondary: 'rgba(120,120,128,0.16)',
    fillTertiary: 'rgba(118,118,128,0.12)',
    accent: '#007AFF',
    accentMuted: 'rgba(0,122,255,0.12)',
    green: '#34C759',
    greenMuted: 'rgba(52,199,89,0.14)',
    orange: '#FF9500',
    orangeMuted: 'rgba(255,149,0,0.14)',
    red: '#FF3B30',
    redMuted: 'rgba(255,59,48,0.14)',
    purple: '#AF52DE',
    purpleMuted: 'rgba(175,82,222,0.14)',
    teal: '#30B0C7',
    yellow: '#FFCC00',
    glassTint: 'rgba(255,255,255,0.55)',
    glassBorder: 'rgba(255,255,255,0.60)',
    shadow: 'rgba(0,0,0,0.10)',
  },
  dark: {
    background: '#000000',
    backgroundElevated: '#1C1C1E',
    backgroundSunken: '#0B0B0D',
    label: '#FFFFFF',
    secondaryLabel: 'rgba(235,235,245,0.60)',
    tertiaryLabel: 'rgba(235,235,245,0.30)',
    separator: 'rgba(84,84,88,0.65)',
    opaqueSeparator: '#38383A',
    fill: 'rgba(120,120,128,0.36)',
    fillSecondary: 'rgba(120,120,128,0.32)',
    fillTertiary: 'rgba(118,118,128,0.24)',
    accent: '#0A84FF',
    accentMuted: 'rgba(10,132,255,0.20)',
    green: '#30D158',
    greenMuted: 'rgba(48,209,88,0.20)',
    orange: '#FF9F0A',
    orangeMuted: 'rgba(255,159,10,0.20)',
    red: '#FF453A',
    redMuted: 'rgba(255,69,58,0.20)',
    purple: '#BF5AF2',
    purpleMuted: 'rgba(191,90,242,0.20)',
    teal: '#40C8E0',
    yellow: '#FFD60A',
    glassTint: 'rgba(28,28,30,0.55)',
    glassBorder: 'rgba(255,255,255,0.12)',
    shadow: 'rgba(0,0,0,0.50)',
  },
} as const;

export type PaletteName = 'light' | 'dark';
export type ThemeColors = (typeof Palette)[PaletteName];

/** Apple's text styles. `letterSpacing` values are the iOS-native tracking. */
export const Typography = {
  largeTitle: { fontSize: 34, lineHeight: 41, fontWeight: '700', letterSpacing: 0.37 },
  title1: { fontSize: 28, lineHeight: 34, fontWeight: '700', letterSpacing: 0.36 },
  title2: { fontSize: 22, lineHeight: 28, fontWeight: '700', letterSpacing: 0.35 },
  title3: { fontSize: 20, lineHeight: 25, fontWeight: '600', letterSpacing: 0.38 },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600', letterSpacing: -0.41 },
  body: { fontSize: 17, lineHeight: 22, fontWeight: '400', letterSpacing: -0.41 },
  callout: { fontSize: 16, lineHeight: 21, fontWeight: '400', letterSpacing: -0.32 },
  subhead: { fontSize: 15, lineHeight: 20, fontWeight: '400', letterSpacing: -0.23 },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '400', letterSpacing: -0.08 },
  caption1: { fontSize: 12, lineHeight: 16, fontWeight: '400', letterSpacing: 0 },
  caption2: { fontSize: 11, lineHeight: 13, fontWeight: '400', letterSpacing: 0.06 },
} as const satisfies Record<string, TextStyle>;

export type TypographyVariant = keyof typeof Typography;

export const Radius = {
  small: 8,
  medium: 12,
  large: 16,
  xLarge: 20,
  card: 22,
  capsule: 999,
} as const;

export const Spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 40,
} as const;

/** iOS renders continuous corners; RN exposes it via `borderCurve` on iOS only. */
export const ContinuousCurve = Platform.select({ ios: 'continuous' as const, default: undefined });

export const FontFamily = Platform.select({
  ios: undefined, // system font == SF Pro
  android: 'sans-serif', // Roboto
  default: 'System',
});

export function font(variant: TypographyVariant): TextStyle {
  return { ...Typography[variant], fontFamily: FontFamily } as TextStyle;
}

/** Semantic accent for a homework / session / payment status. */
export type StatusTone = 'neutral' | 'accent' | 'green' | 'orange' | 'red' | 'purple';

export function toneColors(colors: ThemeColors, tone: StatusTone): { fg: string; bg: string } {
  switch (tone) {
    case 'accent':
      return { fg: colors.accent, bg: colors.accentMuted };
    case 'green':
      return { fg: colors.green, bg: colors.greenMuted };
    case 'orange':
      return { fg: colors.orange, bg: colors.orangeMuted };
    case 'red':
      return { fg: colors.red, bg: colors.redMuted };
    case 'purple':
      return { fg: colors.purple, bg: colors.purpleMuted };
    default:
      return { fg: colors.secondaryLabel, bg: colors.fill };
  }
}
