import { useEffect, type ReactNode } from 'react';
import { type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  interpolate,
  Extrapolation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { timings } from '@/theme/motion';

const START = 0.5;
const OVERSHOOT = 1.08;

type PopInProps = {
  /** Milliseconds before it starts. */
  delay?: number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/** Entrance for badges, checks and dialogs. Plays once on mount; change `key` to replay. */
export function PopIn({ delay = 0, children, style }: PopInProps) {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(reduceMotion ? 1 : START);

  useEffect(() => {
    if (reduceMotion) return;
    scale.set(
      withDelay(
        delay,
        withSequence(withTiming(OVERSHOOT, timings.popOut), withTiming(1, timings.popSettle)),
      ),
    );
  }, [delay, reduceMotion, scale]);

  // Fades in over the first part of the growth, so it never appears at half size.
  const animatedStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scale.get(), [START, 0.8], [0, 1], Extrapolation.CLAMP),
    transform: [{ scale: scale.get() }],
  }));

  return <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>;
}
