import { useEffect, type ReactNode } from 'react';
import { type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { timings } from '@/theme/motion';

/** Points left and right, each swing smaller than the last. */
const SWINGS = [-10, 10, -8, 8, -4, 4, 0];

type ShakeProps = {
  /** Shakes each time this changes to a new non-zero number. */
  trigger: number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/** "No": for a rejected input. Pair it with a message, as Reduce Motion hides the movement. */
export function Shake({ trigger, children, style }: ShakeProps) {
  const reduceMotion = useReducedMotion();
  const offset = useSharedValue(0);

  useEffect(() => {
    if (!trigger || reduceMotion) return;
    offset.set(withSequence(...SWINGS.map((points) => withTiming(points, timings.shake))));
  }, [offset, reduceMotion, trigger]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: offset.get() }],
  }));

  return <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>;
}
