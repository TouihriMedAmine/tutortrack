/**
 * Motion — SwiftUI spring semantics translated to React Native.
 *
 * SwiftUI's `spring(response:dampingFraction:)` is a damped harmonic
 * oscillator. For unit mass:
 *
 *   omega = 2*pi / response        (natural frequency, rad/s)
 *   k (stiffness) = omega^2
 *   c (damping)   = 2 * zeta * omega
 *
 * which is exactly what `Animated.spring` expects. Using the same numbers
 * keeps the app's motion identical to iOS system animations.
 */

import { Animated, Easing } from 'react-native';

export interface SpringConfig {
  stiffness: number;
  damping: number;
  mass: number;
}

export function spring(response: number, dampingFraction: number, mass = 1): SpringConfig {
  const omega = (2 * Math.PI) / response;
  return {
    stiffness: Math.round(omega * omega * mass),
    damping: Math.round(2 * dampingFraction * omega * mass * 10) / 10,
    mass,
  };
}

/** The iOS default interactive spring — used for presses and haptics pairing. */
export const Spring = {
  /** SwiftUI `.spring(response: 0.35, dampingFraction: 0.8)` — press feedback. */
  interactive: spring(0.35, 0.8),
  /** SwiftUI `.spring(response: 0.5, dampingFraction: 0.85)` — list / layout moves. */
  gentle: spring(0.5, 0.85),
  /** SwiftUI `.spring(response: 0.4, dampingFraction: 1.0)` — critically damped, no bounce. */
  smooth: spring(0.4, 1),
  /** SwiftUI `.spring(response: 0.6, dampingFraction: 0.7)` — playful, visible bounce. */
  bouncy: spring(0.6, 0.7),
} as const;

/** iOS-style opacity/timing curve for non-spring transitions. */
export const Ease = Easing.bezier(0.32, 0.72, 0, 1);

export const AnimatedSpring = Animated.spring;

/** Small helper: spring values as an Animated.SpringAnimationConfig. */
export function springConfig(
  config: SpringConfig,
  toValue: number,
): Animated.SpringAnimationConfig {
  return {
    stiffness: config.stiffness,
    damping: config.damping,
    mass: config.mass,
    toValue,
    useNativeDriver: true,
  };
}

/**
 * Attaches a subtle scale + opacity press response, matching the way iOS
 * buttons compress under the finger.
 */
export function usePressableScale(target: Animated.Value, pressed: boolean, to = 0.96) {
  Animated.timing(target, {
    toValue: pressed ? to : 1,
    duration: pressed ? 90 : 180,
    easing: Ease,
    useNativeDriver: true,
  }).start();
}
