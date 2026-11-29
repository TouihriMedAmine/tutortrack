/**
 * Buttons — Apple-style: tinted fills, glass surfaces, spring press feedback
 * paired with haptics (the design skill's "event x channel" feedback rule).
 */

import * as Haptics from 'expo-haptics';
import { ReactNode, useRef } from 'react';
import { ActivityIndicator, Animated, Platform, Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';

import { AppIconName, AppSymbol } from './symbol';
import { useTheme } from '@/hooks/use-theme';
import { ContinuousCurve, Radius, Spacing, font } from '@/theme/tokens';
import { glassShadow } from '@/theme/glass';
import { Spring, springConfig } from '@/theme/motion';

export type ButtonTone = 'filled' | 'glass' | 'tinted' | 'destructive' | 'plain';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  tone?: ButtonTone;
  icon?: AppIconName;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  fullWidth?: boolean;
  /** Secondary label under the button (e.g. a hint). */
  hint?: string;
}

export function Button({
  label,
  onPress,
  tone = 'filled',
  icon,
  disabled = false,
  loading = false,
  style,
  fullWidth = true,
  hint,
}: ButtonProps) {
  const colors = useTheme();
  const scale = useRef(new Animated.Value(1)).current;

  const press = (to: number) => {
    Animated.spring(scale, springConfig(Spring.interactive, to)).start();
  };

  const handlePress = () => {
    if (disabled || loading) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    onPress();
  };

  const surface = (): ViewStyle => {
    switch (tone) {
      case 'glass':
        return {
          backgroundColor: colors.fill,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: colors.glassBorder,
        };
      case 'tinted':
        return { backgroundColor: colors.accentMuted };
      case 'destructive':
        return { backgroundColor: colors.redMuted };
      case 'plain':
        return { backgroundColor: 'transparent' };
      default:
        return { backgroundColor: colors.accent, ...glassShadow(colors, 1) };
    }
  };

  const labelColor =
    tone === 'filled' ? '#FFFFFF' : tone === 'destructive' ? colors.red : tone === 'plain' ? colors.accent : colors.label;

  return (
    <Animated.View style={[{ transform: [{ scale }] }, fullWidth ? styles.fullWidth : null, style]}>
      <Pressable
        onPress={handlePress}
        onPressIn={() => press(0.97)}
        onPressOut={() => press(1)}
        disabled={disabled || loading}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: disabled || loading }}
        style={({ pressed }) => [
          styles.base,
          surface(),
          pressed && tone !== 'plain' ? styles.pressed : null,
          disabled ? styles.disabled : null,
        ]}
      >
        {loading ? (
          <ActivityIndicator color={labelColor} />
        ) : (
          <>
            {icon ? (
              <AppSymbol name={icon} size={17} color={labelColor} weight="semibold" style={styles.icon} />
            ) : null}
            <Text style={[font('headline'), { color: labelColor }]} numberOfLines={1}>
              {label}
            </Text>
          </>
        )}
      </Pressable>
      {hint ? (
        <Text style={[font('caption1'), styles.hint, { color: colors.secondaryLabel }]}>{hint}</Text>
      ) : null}
    </Animated.View>
  );
}

/** Small tappable pill used for filters and segmented choices. */
export function Chip({
  label,
  selected,
  onPress,
  icon,
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
  icon?: AppIconName;
}) {
  const colors = useTheme();
  return (
    <Pressable
      onPress={() => {
        void Haptics.selectionAsync().catch(() => undefined);
        onPress();
      }}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? colors.accent : colors.fill,
          borderColor: selected ? colors.accent : colors.glassBorder,
          opacity: pressed ? 0.7 : 1,
        },
      ]}
    >
      {icon ? (
        <AppSymbol name={icon} size={14} color={selected ? '#FFFFFF' : colors.label} weight="semibold" style={styles.chipIcon} />
      ) : null}
      <Text
        style={[
          font('footnote'),
          { color: selected ? '#FFFFFF' : colors.label, fontWeight: selected ? '600' : '400' },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function ButtonRow({ children }: { children: ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

const styles = StyleSheet.create({
  fullWidth: { width: '100%' },
  base: {
    minHeight: 50,
    borderRadius: Radius.large,
    borderCurve: ContinuousCurve,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.xl,
  },
  pressed: { opacity: 0.82 },
  disabled: { opacity: 0.4 },
  icon: { marginRight: 2 },
  hint: { marginTop: Spacing.sm, textAlign: 'center' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.md,
    height: 32,
    borderRadius: Radius.capsule,
    borderCurve: ContinuousCurve,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipIcon: { marginRight: 1 },
  row: { flexDirection: 'row', gap: Spacing.md },
});
