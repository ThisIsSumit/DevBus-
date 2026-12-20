import { useEffect, type ReactNode } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { timings } from '@/theme/motion';

/** Degrees, each swing smaller than the last. */
const SWINGS = [-14, 12, -9, 6, -3, 0];

type WiggleProps = {
  /** Shakes each time this changes to a truthy value: a boolean, or a counter to repeat. */
  trigger: boolean | number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/** Swings from the top edge, like a hanging bell. */
export function Wiggle({ trigger, children, style }: WiggleProps) {
  const reduceMotion = useReducedMotion();
  const angle = useSharedValue(0);

  useEffect(() => {
    if (!trigger || reduceMotion) return;
    angle.set(withSequence(...SWINGS.map((degrees) => withTiming(degrees, timings.wiggle))));
  }, [angle, reduceMotion, trigger]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${angle.get()}deg` }],
  }));

  return <Animated.View style={[styles.pivot, style, animatedStyle]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  pivot: { transformOrigin: 'top' },
});
