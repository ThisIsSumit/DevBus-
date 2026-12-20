import { useEffect, useMemo } from 'react';
import Animated, { useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { svgPathProperties } from 'svg-path-properties';

import { timings } from '@/theme/motion';
import { colors } from '@/theme/tokens';

const AnimatedPath = Animated.createAnimatedComponent(Path);

const LINE = 4;
const CASING = 12;

type RouteLineProps = {
  /** SVG path, from the first stop to the last. */
  d: string;
  width: number;
  height: number;
  /** How far the bus has travelled, 0 to 1. Changes glide. */
  progress: number;
  /** Stop positions along the line, 0 to 1. */
  stops?: readonly number[];
};

/** For drawn maps. On react-native-maps, use Polylines with the same colours and widths. */
export function RouteLine({ d, width, height, progress, stops = [] }: RouteLineProps) {
  const path = useMemo(() => new svgPathProperties(d), [d]);
  const length = path.getTotalLength();
  const travelled = useSharedValue(progress);

  useEffect(() => {
    travelled.set(withTiming(progress, timings.glide));
  }, [progress, travelled]);

  // Hidden at 0, where a round cap would leave a dot.
  const passedProps = useAnimatedProps(() => ({
    strokeDashoffset: length * (1 - travelled.get()),
    opacity: travelled.get() === 0 ? 0 : 1,
  }));

  return (
    <Svg width={width} height={height} fill="none" strokeLinecap="round">
      <Path d={d} stroke={colors.surface} strokeWidth={CASING} />
      <Path d={d} stroke={colors.pine} strokeWidth={LINE} />
      <AnimatedPath
        d={d}
        stroke={colors.routePassed}
        strokeWidth={LINE}
        strokeDasharray={[length, length]}
        animatedProps={passedProps}
      />
      {stops.map((stop) => {
        const { x, y } = path.getPointAtLength(length * stop);
        return (
          <Circle
            key={stop}
            cx={x}
            cy={y}
            r={5.8}
            fill={colors.surface}
            stroke={stop <= progress ? colors.routePassed : colors.pine}
            strokeWidth={3}
          />
        );
      })}
    </Svg>
  );
}
