import { useIsFocused } from 'expo-router';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { timings } from '@/theme/motion';

/** How far the ring grows, relative to `size`. Measured from design 16-sharing-live. */
export const PULSE_GROWTH = 2.6;
export const PULSE_OPACITY = 0.6;
export const PULSE_LINE = 2;

type PulseRingProps = {
  color: string;
  /** Diameter of the child; the ring starts here. */
  size: number;
  /** Milliseconds before the first ring. */
  delay?: number;
  /** How visible the ring is at first. */
  opacity?: number;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/**
 * Marks something live. With Reduce Motion on, only the child is shown. It rests while its screen
 * is covered: tabs stay mounted, and rings nobody sees would still cost every frame.
 */
export function PulseRing({
  color,
  size,
  delay = 0,
  opacity = PULSE_OPACITY,
  children,
  style,
}: PulseRingProps) {
  const reduceMotion = useReducedMotion();
  const focused = useIsFocused();
  const progress = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion || !focused) return;
    progress.set(0);
    progress.set(withDelay(delay, withRepeat(withTiming(1, timings.pulse), -1)));
    return () => cancelAnimation(progress);
  }, [delay, focused, progress, reduceMotion]);

  // Laid out at full size and scaled down, so its edge stays sharp as it grows.
  const ringStyle = useAnimatedStyle(() => {
    const p = progress.get();
    return {
      opacity: p === 0 ? 0 : interpolate(p, [0, 1], [opacity, 0]),
      transform: [{ scale: interpolate(p, [0, 1], [1 / PULSE_GROWTH, 1]) }],
    };
  });

  const diameter = size * PULSE_GROWTH;

  return (
    <View style={[styles.center, style]}>
      {reduceMotion ? null : (
        <Animated.View
          style={[
            styles.ring,
            { width: diameter, height: diameter, borderRadius: diameter / 2, borderColor: color },
            ringStyle,
          ]}
        />
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', borderWidth: PULSE_LINE, pointerEvents: 'none' },
});
