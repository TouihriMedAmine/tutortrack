/**
 * SF Symbols on iOS, Material Symbols on Android — one component, one API.
 *
 * `expo-symbols` renders native SF Symbols on iOS (including the symbol
 * effects used by the design skill: bounce, pulse, scale) and falls back to
 * the Material Symbols font on Android.
 */

import { SymbolView, SFSymbol, AndroidSymbol } from 'expo-symbols';
import { ComponentProps, ReactNode } from 'react';
import { StyleProp, Text, ViewStyle } from 'react-native';

export type IconName = {
  ios: SFSymbol;
  android: AndroidSymbol;
};

/** Semantic icon registry — one entry per concept used across the app. */
export const Icons = {
  home: { ios: 'house.fill', android: 'home' },
  calendar: { ios: 'calendar', android: 'calendar_month' },
  book: { ios: 'book.fill', android: 'menu_book' },
  bell: { ios: 'bell.fill', android: 'notifications' },
  bellSlash: { ios: 'bell.slash.fill', android: 'notifications_off' },
  person: { ios: 'person.fill', android: 'person' },
  personAdd: { ios: 'person.badge.plus', android: 'person_add' },
  users: { ios: 'person.2.fill', android: 'group' },
  plus: { ios: 'plus', android: 'add' },
  check: { ios: 'checkmark', android: 'check' },
  checkCircle: { ios: 'checkmark.circle.fill', android: 'check_circle' },
  xCircle: { ios: 'xmark.circle.fill', android: 'cancel' },
  clock: { ios: 'clock.fill', android: 'schedule' },
  chevronRight: { ios: 'chevron.right', android: 'chevron_right' },
  chevronLeft: { ios: 'chevron.left', android: 'chevron_left' },
  chevronDown: { ios: 'chevron.down', android: 'keyboard_arrow_down' },
  camera: { ios: 'camera.fill', android: 'photo_camera' },
  photo: { ios: 'photo.fill', android: 'image' },
  money: { ios: 'banknote.fill', android: 'payments' },
  creditCard: { ios: 'creditcard.fill', android: 'credit_card' },
  gear: { ios: 'gearshape.fill', android: 'settings' },
  globe: { ios: 'globe', android: 'language' },
  server: { ios: 'server.rack', android: 'dns' },
  signout: { ios: 'rectangle.portrait.and.arrow.right', android: 'logout' },
  bellBadge: { ios: 'bell.badge.fill', android: 'notifications_active' },
  exclamation: { ios: 'exclamationmark.triangle.fill', android: 'warning' },
  inbox: { ios: 'tray.fill', android: 'inbox' },
  pencil: { ios: 'pencil', android: 'edit' },
  trash: { ios: 'trash.fill', android: 'delete' },
  link: { ios: 'link', android: 'link' },
  graduation: { ios: 'graduationcap.fill', android: 'school' },
  sparkles: { ios: 'sparkles', android: 'auto_awesome' },
  paperclip: { ios: 'paperclip', android: 'attach_file' },
  refresh: { ios: 'arrow.clockwise', android: 'refresh' },
  arrowRight: { ios: 'arrow.right', android: 'arrow_forward' },
  squareStack: { ios: 'square.stack.3d.up.fill', android: 'layers' },
  info: { ios: 'info.circle.fill', android: 'info' },
  lock: { ios: 'lock.fill', android: 'lock' },
  eye: { ios: 'eye.fill', android: 'visibility' },
} satisfies Record<string, IconName>;

export type AppIconName = keyof typeof Icons;

export type SymbolEffect = NonNullable<ComponentProps<typeof SymbolView>['animationSpec']>;

export interface AppSymbolProps {
  name: AppIconName;
  size?: number;
  color?: string;
  weight?: ComponentProps<typeof SymbolView>['weight'];
  /** SF Symbol animation effect — bounce / pulse / scale (iOS 17+). */
  effect?: 'bounce' | 'pulse' | 'scale';
  /** Repeat the effect indefinitely (used for pending reminders). */
  repeating?: boolean;
  style?: StyleProp<ViewStyle>;
  /** Rendered when the platform has no equivalent symbol. */
  fallback?: ReactNode;
}

export function AppSymbol({
  name,
  size = 22,
  color = '#000',
  weight = 'semibold',
  effect,
  repeating,
  style,
  fallback,
}: AppSymbolProps) {
  const symbol = Icons[name];
  const animationSpec = effect
    ? ({
        effect: { type: effect },
        repeating,
      } as SymbolEffect)
    : undefined;

  return (
    <SymbolView
      name={{ ios: symbol.ios, android: symbol.android, web: symbol.android }}
      fallback={fallback}
      size={size}
      tintColor={color}
      weight={weight}
      type="hierarchical"
      animationSpec={animationSpec}
      style={style}
    />
  );
}

/** Text-based fallback used on platforms without symbol support. */
export function SymbolFallback({
  char,
  color = '#000',
  size = 18,
}: {
  char: string;
  color?: string;
  size?: number;
}) {
  return (
    <Text style={{ color, fontSize: size, lineHeight: size * 1.15, textAlign: 'center' }}>{char}</Text>
  );
}
