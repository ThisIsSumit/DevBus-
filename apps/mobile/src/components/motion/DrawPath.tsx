import { useEffect, useMemo } from 'react';
import Animated, {
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { Path, type PathProps } from 'react-native-svg';
import { svgPathProperties } from 'svg-path-properties';

import { durations, timings } from '@/theme/motion';

const AnimatedPath = Animated.createAnimatedComponent(Path);

type DrawPathProps = Omit<PathProps, 'd' | 'strokeDasharray' | 'strokeDashoffset' | 'opacity'> & {
  d: string;
  /** Milliseconds before it starts. */
  delay?: number;
  /** Milliseconds to draw the whole path. */
  duration?: number;
};

/** Use inside an <Svg>. Draws on mount and whenever `d` changes; change `key` to replay. */
export function DrawPath({ d, delay = 0, duration = durations.draw, ...path }: DrawPathProps) {
  const reduceMotion = useReducedMotion();
  const length = useMemo(() => new svgPathProperties(d).getTotalLength(), [d]);
  const progress = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) return;
    progress.set(0);
    progress.set(withDelay(delay, withTiming(1, { ...timings.draw, duration })));
  }, [d, delay, duration, progress, reduceMotion]);

  // Hidden until it starts: a round cap would otherwise leave a dot at the first point.
  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: length * (1 - progress.get()),
    opacity: progress.get() === 0 ? 0 : 1,
  }));

  return (
    <AnimatedPath
      fill="none"
      {...path}
      d={d}
      strokeDasharray={[length, length]}
      animatedProps={animatedProps}
    />
  );
}
