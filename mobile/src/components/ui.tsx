/**
 * Shared UI primitives — rows, chips, fields, empty states, sheets.
 */

import * as Haptics from 'expo-haptics';
import { ReactNode, useEffect, useRef } from 'react';
import {
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { AppIconName, AppSymbol } from './symbol';
import { useTheme } from '@/hooks/use-theme';
import { ContinuousCurve, Palette, Radius, Spacing, StatusTone, font, toneColors } from '@/theme/tokens';
import { GlassSurface } from '@/theme/glass';
import { Spring, springConfig } from '@/theme/motion';

/* -------------------------------------------------------------------------- */
/* Text field                                                                 */
/* -------------------------------------------------------------------------- */

export function Field({
  label,
  hint,
  style,
  ...props
}: Omit<TextInputProps, 'style'> & { label?: string; hint?: string; style?: StyleProp<ViewStyle> }) {
  const colors = useTheme();
  return (
    <View style={[styles.fieldWrap, style]}>
      {label ? (
        <Text style={[font('footnote'), { color: colors.secondaryLabel, marginBottom: Spacing.xs }]}>
          {label}
        </Text>
      ) : null}
      <TextInput
        placeholderTextColor={colors.tertiaryLabel}
        {...props}
        style={[
          font('body'),
          styles.input,
          {
            color: colors.label,
            backgroundColor: colors.fill,
            borderColor: colors.glassBorder,
          },
        ]}
      />
      {hint ? (
        <Text style={[font('caption1'), { color: colors.tertiaryLabel, marginTop: Spacing.xs }]}>{hint}</Text>
      ) : null}
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* Row — the main list building block                                          */
/* -------------------------------------------------------------------------- */

export interface RowProps {
  title: string;
  subtitle?: string;
  icon?: AppIconName;
  iconColor?: string;
  right?: ReactNode;
  onPress?: () => void;
  chevron?: boolean;
  tone?: StatusTone;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function Row({
  title,
  subtitle,
  icon,
  iconColor,
  right,
  onPress,
  chevron,
  tone,
  children,
  style,
}: RowProps) {
  const colors = useTheme();
  const content = (
    <View style={[styles.row, style]}>
      {icon ? (
        <View style={[styles.rowIcon, { backgroundColor: tone ? toneColors(colors, tone).bg : colors.fill }]}>
          <AppSymbol name={icon} size={19} color={iconColor ?? (tone ? toneColors(colors, tone).fg : colors.label)} />
        </View>
      ) : null}
      <View style={styles.rowText}>
        <Text style={[font('body'), { color: colors.label }]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[font('footnote'), { color: colors.secondaryLabel }]} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
        {children}
      </View>
      {right}
      {chevron ? <AppSymbol name="chevronRight" size={16} color={colors.tertiaryLabel} weight="semibold" /> : null}
    </View>
  );

  if (!onPress) return content;

  return (
    <Pressable
      onPress={() => {
        void Haptics.selectionAsync().catch(() => undefined);
        onPress();
      }}
      style={({ pressed }) => (pressed ? { opacity: 0.6 } : null)}
    >
      {content}
    </Pressable>
  );
}

/* -------------------------------------------------------------------------- */
/* Section header & empty state                                                */
/* -------------------------------------------------------------------------- */

export function SectionHeader({
  title,
  action,
  onAction,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
}) {
  const colors = useTheme();
  return (
    <View style={styles.sectionHeader}>
      <Text style={[font('footnote'), { color: colors.secondaryLabel, textTransform: 'uppercase' }]}>
        {title.toUpperCase()}
      </Text>
      {action && onAction ? (
        <Pressable onPress={onAction} hitSlop={8}>
          <Text style={[font('footnote'), { color: colors.accent, fontWeight: '600' }]}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  message,
  action,
}: {
  icon: AppIconName;
  title: string;
  message?: string;
  action?: ReactNode;
}) {
  const colors = useTheme();
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: colors.fill }]}>
        <AppSymbol name={icon} size={26} color={colors.secondaryLabel} weight="regular" />
      </View>
      <Text style={[font('headline'), { color: colors.label, textAlign: 'center' }]}>{title}</Text>
      {message ? (
        <Text style={[font('footnote'), { color: colors.secondaryLabel, textAlign: 'center' }]}>{message}</Text>
      ) : null}
      {action}
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* Chips, avatars, tiles                                                       */
/* -------------------------------------------------------------------------- */

export function StatusChip({ label, tone = 'neutral' }: { label: string; tone?: StatusTone }) {
  const colors = useTheme();
  const { fg, bg } = toneColors(colors, tone);
  return (
    <View style={[styles.chip, { backgroundColor: bg }]}>
      <Text style={[font('caption1'), { color: fg, fontWeight: '600' }]}>{label}</Text>
    </View>
  );
}

const AVATAR_COLORS = ['#007AFF', '#34C759', '#FF9500', '#AF52DE', '#30B0C7', '#FF3B30'];

export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
  const hash = name.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const color = AVATAR_COLORS[hash % AVATAR_COLORS.length];

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: '#FFFFFF', fontSize: size * 0.38, fontWeight: '600' }}>{initials || '?'}</Text>
    </View>
  );
}

/** Compact metric tile used on the dashboard. */
export function StatTile({
  value,
  label,
  icon,
  tone = 'neutral',
  onPress,
}: {
  value: string | number;
  label: string;
  icon: AppIconName;
  tone?: StatusTone;
  onPress?: () => void;
}) {
  const colors = useTheme();
  const { fg, bg } = toneColors(colors, tone);
  const body = (
    <GlassSurface style={styles.tile} radius={Radius.large}>
      <View style={[styles.tileIcon, { backgroundColor: bg }]}>
        <AppSymbol name={icon} size={18} color={fg} weight="semibold" />
      </View>
      <Text style={[font('title2'), { color: colors.label }]} numberOfLines={1}>
        {value}
      </Text>
      <Text style={[font('caption1'), { color: colors.secondaryLabel }]} numberOfLines={2}>
        {label}
      </Text>
    </GlassSurface>
  );
  if (!onPress) return body;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => (pressed ? { opacity: 0.65 } : null)}>
      {body}
    </Pressable>
  );
}

/** Ring showing how many sessions remain before the parent must top up. */
export function BalanceRing({
  remaining,
  threshold,
  size = 72,
}: {
  remaining: number;
  threshold: number;
  size?: number;
}) {
  const colors = useTheme();
  const strokeWidth = size * 0.11;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const capacity = Math.max(remaining, threshold);
  const progress = capacity > 0 ? Math.min(1, remaining / capacity) : 0;
  const low = remaining <= threshold;
  const tone: StatusTone = low ? 'orange' : 'green';
  const { fg } = toneColors(colors, tone);

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={colors.fill}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={fg}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={circumference * (1 - progress)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <Text style={[font('headline'), { color: colors.label, position: 'absolute' }]}>{remaining}</Text>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* Sheet — modal form container                                                */
/* -------------------------------------------------------------------------- */

export function Sheet({
  visible,
  onClose,
  title,
  children,
  footer,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const colors = useTheme();
  const translate = useRef(new Animated.Value(40)).current;
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      translate.setValue(40);
      fade.setValue(0);
      Animated.parallel([
        Animated.spring(translate, springConfig(Spring.gentle, 0)),
        Animated.timing(fade, { toValue: 1, duration: 180, useNativeDriver: true }),
      ]).start();
    }
  }, [visible, translate, fade]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Animated.View style={[styles.sheetBackdrop, { backgroundColor: colors.shadow, opacity: fade }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      </Animated.View>
      <Animated.View
        style={[
          styles.sheet,
          {
            backgroundColor: colors.backgroundElevated,
            borderColor: colors.glassBorder,
            transform: [{ translateY: translate }],
            opacity: fade,
          },
        ]}
      >
        <View style={styles.sheetHeader}>
          <Text style={[font('title3'), { color: colors.label, flex: 1 }]} numberOfLines={1}>
            {title}
          </Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button">
            <AppSymbol name="xCircle" size={24} color={colors.secondaryLabel} weight="regular" />
          </Pressable>
        </View>
        <ScrollView
          style={styles.sheetBody}
          contentContainerStyle={styles.sheetBodyContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
        {footer ? <View style={styles.sheetFooter}>{footer}</View> : null}
      </Animated.View>
    </Modal>
  );
}

/** Horizontal chip row used for filters. */
export function FilterRow({ children }: { children: ReactNode }) {
  return <View style={styles.filterRow}>{children}</View>;
}

const styles = StyleSheet.create({
  fieldWrap: { gap: 0 },
  input: {
    minHeight: 48,
    borderRadius: Radius.medium,
    borderCurve: ContinuousCurve,
    paddingHorizontal: Spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderRadius: Radius.large,
    borderCurve: ContinuousCurve,
    backgroundColor: 'transparent',
  },
  rowIcon: {
    width: 34,
    height: 34,
    borderRadius: Radius.small + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: { flex: 1, gap: 2 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xs,
    marginBottom: Spacing.xs,
  },
  empty: { alignItems: 'center', gap: Spacing.sm, paddingVertical: Spacing.xxxl },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: Radius.capsule,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xs,
  },
  chip: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: Radius.capsule,
    alignSelf: 'flex-start',
  },
  tile: { flex: 1, minWidth: 0, padding: Spacing.md, gap: Spacing.xs },
  tileIcon: {
    width: 30,
    height: 30,
    borderRadius: Radius.small,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xs,
  },
  sheetBackdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: '88%',
    borderTopLeftRadius: Radius.card,
    borderTopRightRadius: Radius.card,
    borderCurve: ContinuousCurve,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  sheetBody: { maxHeight: 520 },
  sheetBodyContent: { paddingHorizontal: Spacing.xl, paddingBottom: Spacing.lg, gap: Spacing.lg },
  sheetFooter: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xl,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(128,128,128,0.25)',
    gap: Spacing.sm,
  },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
});
