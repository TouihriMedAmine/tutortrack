/**
 * Floating glass tab bar — a single Liquid Glass capsule shared by every role.
 * On iOS 26 the real native material is used; elsewhere it falls back to a
 * blurred material with the same geometry.
 */

import { BottomTabBarProps } from 'expo-router/js-tabs';
import { useEffect, useRef } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { AppIconName, AppSymbol } from './symbol';
import { useNotifications } from '@/lib/notify-context';
import { useTheme } from '@/hooks/use-theme';
import { GlassSurface } from '@/theme/glass';
import { Radius, Spacing, font } from '@/theme/tokens';
import { Spring, springConfig } from '@/theme/motion';

const TAB_ICONS: Record<string, AppIconName> = {
  index: 'home',
  sessions: 'calendar',
  homework: 'book',
  notifications: 'bell',
  profile: 'person',
};

export function GlassTabBar({ state, descriptors, navigateToTab, insets }: BottomTabBarProps) {
  const colors = useTheme();
  const { unread } = useNotifications();
  const indicator = useRef(new Animated.Value(0)).current;

  const routes = state.routes;
  const activeIndex = state.index;

  useEffect(() => {
    Animated.spring(indicator, springConfig(Spring.gentle, activeIndex)).start();
  }, [activeIndex, indicator]);

  const itemWidth = 72;
  const barWidth = Math.min(itemWidth * routes.length + 16, 420);
  const bottomInset = Math.max(insets?.bottom ?? 0, 10);

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { paddingBottom: bottomInset }]}>
      <GlassSurface
        variant="regular"
        interactive
        radius={Radius.capsule}
        bordered
        style={[styles.bar, { width: barWidth }]}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            styles.indicator,
            {
              width: itemWidth,
              backgroundColor: colors.accentMuted,
              transform: [
                {
                  translateX: indicator.interpolate({
                    inputRange: [0, Math.max(routes.length - 1, 1)],
                    outputRange: [0, itemWidth * (routes.length - 1)],
                  }),
                },
              ],
            },
          ]}
        />
        {routes.map((route, index) => {
          const focused = index === activeIndex;
          const title = descriptors[route.key]?.options?.title;
          const label = typeof title === 'string' ? title : route.name;
          const showBadge = route.name === 'notifications' && unread > 0;

          return (
            <Pressable
              key={route.key}
              accessibilityRole="button"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={label}
              onPress={() => navigateToTab(route.key)}
              style={styles.item}
            >
              <View>
                <AppSymbol
                  name={TAB_ICONS[route.name] ?? 'home'}
                  size={22}
                  color={focused ? colors.accent : colors.secondaryLabel}
                  weight={focused ? 'semibold' : 'regular'}
                />
                {showBadge ? (
                  <View
                    style={[styles.badge, { backgroundColor: colors.red, borderColor: colors.background }]}
                  >
                    <Text style={[font('caption2'), styles.badgeText, { color: '#FFFFFF' }]}>
                      {unread > 9 ? '9+' : unread}
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text
                numberOfLines={1}
                style={[
                  font('caption2'),
                  styles.label,
                  { color: focused ? colors.accent : colors.secondaryLabel },
                ]}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </GlassSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 58,
    paddingHorizontal: 8,
    ...(Platform.OS === 'android' ? { elevation: 12 } : null),
  },
  indicator: {
    position: 'absolute',
    top: 6,
    bottom: 6,
    borderRadius: Radius.capsule,
  },
  item: {
    width: 72,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: 4,
  },
  label: { fontWeight: '500' },
  badge: {
    position: 'absolute',
    top: -4,
    right: -8,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: { fontWeight: '700', fontSize: 9 },
});
