/**
 * Screen scaffolding with the iOS large-title collapsing header.
 */

import { ReactNode, useRef } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppSymbol, AppIconName } from './symbol';
import { useTheme } from '@/hooks/use-theme';
import { ContinuousCurve, Palette, Radius, Spacing, font } from '@/theme/tokens';

export interface ScreenProps {
  title: string;
  subtitle?: string;
  /** Right-hand accessory in the navigation bar (usually a glass button). */
  right?: ReactNode;
  children: ReactNode;
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  /** Sticky footer (e.g. a primary action). */
  footer?: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
  /** Large title is used on the root tabs, inline title on pushed screens. */
  largeTitle?: boolean;
}

export function Screen({
  title,
  subtitle,
  right,
  children,
  scroll = true,
  refreshing = false,
  onRefresh,
  footer,
  contentStyle,
  largeTitle = true,
}: ScreenProps) {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const scrollY = useRef(new Animated.Value(0)).current;

  const titleScale = scrollY.interpolate({
    inputRange: [0, 44],
    outputRange: [1, 0.58],
    extrapolate: 'clamp',
  });
  const separatorOpacity = scrollY.interpolate({
    inputRange: [0, 16],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  const header = (
    <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
      <View style={styles.headerRow}>
        <View style={styles.headerTitleWrap}>
          <Animated.Text
            numberOfLines={1}
            style={[font('largeTitle'), styles.largeTitle, { color: colors.label, transform: [{ scale: titleScale }] }]}
          >
            {title}
          </Animated.Text>
          {subtitle ? (
            <Text style={[font('footnote'), styles.subtitle, { color: colors.secondaryLabel }]} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {right ? <View style={styles.headerRight}>{right}</View> : null}
      </View>
      <Animated.View
        style={[
          styles.separator,
          { backgroundColor: colors.separator, opacity: separatorOpacity },
        ]}
      />
    </View>
  );

  const body = scroll ? (
    <Animated.ScrollView
      onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
        useNativeDriver: true,
      })}
      scrollEventThrottle={16}
      refreshControl={
        onRefresh ? (
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.secondaryLabel} />
        ) : undefined
      }
      contentContainerStyle={[
        styles.content,
        { paddingBottom: insets.bottom + 120 },
        contentStyle,
      ]}
      showsVerticalScrollIndicator={false}
    >
      {children}
    </Animated.ScrollView>
  ) : (
    <View style={[styles.content, styles.flex, { paddingBottom: insets.bottom + 120 }, contentStyle]}>{children}</View>
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      {header}
      {body}
      {footer ? (
        <View style={[styles.footer, { paddingBottom: insets.bottom + Spacing.md, backgroundColor: colors.background }]}>
          {footer}
        </View>
      ) : null}
    </View>
  );
}

/** Round glass button used in navigation bars. */
export function GlassIconButton({
  icon,
  onPress,
  color,
  size = 20,
  accessibilityLabel,
}: {
  icon: AppIconName;
  onPress: () => void;
  color?: string;
  size?: number;
  accessibilityLabel?: string;
}) {
  const colors = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={8}
      style={({ pressed }) => [
        styles.iconButton,
        {
          backgroundColor: colors.fill,
          borderColor: colors.glassBorder,
          opacity: pressed ? 0.6 : 1,
        },
      ]}
    >
      <AppSymbol name={icon} size={size} color={color ?? colors.label} weight="semibold" />
    </Pressable>
  );
}

/** Back button for pushed screens. */
export function BackButton({ onPress, label }: { onPress: () => void; label: string }) {
  const colors = useTheme();
  return (
    <Pressable onPress={onPress} hitSlop={10} style={styles.backButton} accessibilityRole="button">
      <AppSymbol name="chevronLeft" size={20} color={colors.accent} weight="semibold" />
      <Text style={[font('body'), { color: colors.accent }]}>{`  ${label}`}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  header: { paddingHorizontal: Spacing.xl },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: Spacing.md,
    paddingBottom: Spacing.md,
  },
  headerTitleWrap: { flex: 1 },
  largeTitle: { transformOrigin: 'left' },
  subtitle: { marginTop: 2 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  separator: { height: StyleSheet.hairlineWidth },
  content: { paddingHorizontal: Spacing.xl, paddingTop: Spacing.lg, gap: Spacing.lg },
  footer: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'transparent',
  },
  iconButton: {
    width: 34,
    height: 34,
    borderRadius: Radius.capsule,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  backButton: { flexDirection: 'row', alignItems: 'center' },
});
