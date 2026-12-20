import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Ellipse } from 'react-native-svg';

import { PopIn, PulseRing } from '@/components/motion';
import { PinMark } from '@/components/ui';
import { timings } from '@/theme/motion';
import { colors } from '@/theme/tokens';

import { timeline } from '../timeline';

const DROP = -60;
const SHADOW = { width: 52, height: 20 };

/** The map pin falls, bounces and settles on its shadow. 96 x 127 pt, as in 01-splash.png. */
export function PinLogo() {
  const reduceMotion = useReducedMotion();
  const fall = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) return;
    fall.set(withDelay(timeline.pin, withTiming(1, timings.drop)));
  }, [fall, reduceMotion]);

  const pinStyle = useAnimatedStyle(() => ({
    opacity: interpolate(fall.get(), [0, 0.3], [0, 1], 'clamp'),
    transform: [{ translateY: (1 - fall.get()) * DROP }],
  }));

  return (
    <View style={styles.logo}>
      <PopIn delay={timeline.shadow} style={styles.shadow}>
        {/* Flattened, so the round pulse lies on the ground like the shadow. */}
        <View style={styles.ground}>
          <PulseRing color={colors.pineMint} size={SHADOW.width} delay={timeline.shadow} />
        </View>
        <Svg width={SHADOW.width} height={SHADOW.height}>
          <Ellipse
            cx={26}
            cy={10}
            rx={25}
            ry={9}
            fill={colors.pineDark}
            stroke={colors.pineMint}
            strokeWidth={2}
          />
        </Svg>
      </PopIn>
      <Animated.View style={pinStyle}>
        <PinMark width={96} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  logo: { width: 96, height: 127 },
  shadow: { position: 'absolute', left: 22, top: 107, ...SHADOW },
  ground: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ scaleY: SHADOW.height / SHADOW.width }],
  },
});
