import { Children, useEffect, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { durations, timings } from '@/theme/motion';

const RISE = 18;

type FadeRiseProps = {
  /** Milliseconds before it starts. */
  delay?: number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/** Plays once on mount. Change `key` to replay. */
export function FadeRise({ delay = 0, children, style }: FadeRiseProps) {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) return;
    progress.set(withDelay(delay, withTiming(1, timings.enter)));
  }, [delay, progress, reduceMotion]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [{ translateY: (1 - progress.get()) * RISE }],
  }));

  return <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>;
}

type StaggerProps = {
  /** Milliseconds before the first child. */
  delay?: number;
  /** Milliseconds between children. */
  step?: number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/**
 * Brings its children in one after another. For short, fixed lists. FlashList recycles
 * its cells, so there wrap only the first screenful of rows in FadeRise instead.
 */
export function Stagger({ delay = 0, step = durations.stagger, children, style }: StaggerProps) {
  return (
    <View style={style}>
      {Children.map(children, (child, index) =>
        child == null || typeof child === 'boolean' ? null : (
          <FadeRise delay={delay + index * step}>{child}</FadeRise>
        ),
      )}
    </View>
  );
}
