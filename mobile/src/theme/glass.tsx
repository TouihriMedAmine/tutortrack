/**
 * Liquid Glass materials.
 *
 * On iOS 26+ we use the real `expo-glass-effect` native views (the same
 * `.glassEffect()` material Apple's system apps use). On Android and older
 * iOS we fall back to a blurred material with the same tint, border and
 * specular highlight so the app still reads as "glassy" everywhere.
 */

import { GlassContainer, GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { BlurView } from 'expo-blur';
import { ReactNode } from 'react';
import { Platform, StyleProp, StyleSheet, useColorScheme, ViewStyle } from 'react-native';

import { ContinuousCurve, Radius, ThemeColors, Palette } from './tokens';

export type GlassVariant = 'clear' | 'regular' | 'none';

let cachedAvailability: boolean | null = null;

export function glassAvailable(): boolean {
  if (cachedAvailability === null) {
    try {
      cachedAvailability = isLiquidGlassAvailable();
    } catch {
      cachedAvailability = false;
    }
  }
  return cachedAvailability;
}

export interface GlassSurfaceProps {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Apple's material styles: clear (thin), regular (default), none (flat). */
  variant?: GlassVariant;
  tintColor?: string;
  /** Interactive glass reacts to touch — used for floating controls. */
  interactive?: boolean;
  radius?: number;
  /** Draw the hairline specular border Apple uses on glass materials. */
  bordered?: boolean;
  padded?: boolean;
  testID?: string;
}

export function GlassSurface({
  children,
  style,
  variant = 'regular',
  tintColor,
  interactive = false,
  radius = Radius.card,
  bordered = true,
  padded = false,
  testID,
}: GlassSurfaceProps) {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const colors = Palette[scheme];
  const shape: StyleProp<ViewStyle> = [
    { borderRadius: radius, borderCurve: ContinuousCurve, overflow: 'hidden' },
    bordered
      ? {
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: colors.glassBorder,
        }
      : null,
    padded ? { padding: 16 } : null,
    style,
  ];

  if (glassAvailable()) {
    return (
      <GlassView
        testID={testID}
        glassEffectStyle={variant}
        tintColor={tintColor}
        isInteractive={interactive}
        colorScheme={scheme}
        style={shape}
      >
        {children}
      </GlassView>
    );
  }

  return (
    <BlurView
      testID={testID}
      intensity={70}
      tint={Platform.OS === 'ios' ? (scheme === 'dark' ? 'systemThickMaterialDark' : 'systemThinMaterialLight') : undefined}
      style={[shape, { backgroundColor: colors.glassTint }]}
    >
      {children}
    </BlurView>
  );
}

/** Wraps several glass surfaces so they merge into one material (like iOS). */
export function GlassGroup({
  children,
  spacing = 8,
  style,
}: {
  children: ReactNode;
  spacing?: number;
  style?: StyleProp<ViewStyle>;
}) {
  if (glassAvailable()) {
    return (
      <GlassContainer spacing={spacing} style={style}>
        {children}
      </GlassContainer>
    );
  }
  return <>{children}</>;
}

/** Convenience: a padded glass card. */
export function GlassCard({
  children,
  style,
  ...rest
}: GlassSurfaceProps) {
  return (
    <GlassSurface style={style} padded {...rest}>
      {children}
    </GlassSurface>
  );
}

export function glassShadow(colors: ThemeColors, level: 1 | 2 | 3 = 1): ViewStyle {
  const radii = { 1: 8, 2: 16, 3: 28 };
  const opacities = { 1: 0.05, 2: 0.09, 3: 0.14 };
  return {
    shadowColor: colors.shadow,
    shadowOpacity: opacities[level],
    shadowRadius: radii[level],
    shadowOffset: { width: 0, height: level === 1 ? 2 : level * 3 },
    elevation: level * 3,
  };
}
