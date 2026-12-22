import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { RollingNumber, Wiggle } from '@/components/motion';
import { Icon } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { useNow } from '@/hooks/useNow';
import { typeFor } from '@/theme/hindi';
import { easings } from '@/theme/motion';
import { colors, radii, space, type } from '@/theme/tokens';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const SIZE = 148;
const STROKE = 12.6;
const RADIUS = (SIZE - STROKE) / 2;
const LENGTH = 2 * Math.PI * RADIUS;
const WIGGLE_EVERY = 2400;
const circle = { cx: SIZE / 2, cy: SIZE / 2, r: RADIUS, fill: 'none', strokeWidth: STROKE };

type CountdownRingProps = {
  /** When the bus arrives, in milliseconds since 1970. */
  time: number;
  /** Time for which the ring is full, in milliseconds. */
  total: number;
  /** "4:32", or "5 min" with Reduce Motion on. */
  text: string;
  /** Part of the ring left, 0 to 1. Only used with Reduce Motion on. */
  part: number;
};

/** The ring empties at a steady pace until the bus arrives. */
export function CountdownRing({ time, total, text, part }: CountdownRingProps) {
  const reduceMotion = useReducedMotion();
  const left = useSharedValue(1);

  useEffect(() => {
    if (reduceMotion) return;
    const remaining = Math.max(0, time - Date.now());
    left.set(Math.min(1, remaining / total));
    left.set(withTiming(0, { duration: remaining, easing: easings.glide }));
  }, [left, reduceMotion, time, total]);

  useEffect(() => {
    if (reduceMotion) left.set(part);
  }, [left, part, reduceMotion]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: LENGTH * (1 - left.get()),
  }));

  return (
    <View style={styles.ring}>
      <Svg width={SIZE} height={SIZE} style={styles.arc}>
        <Circle {...circle} stroke={colors.neutral} />
        <AnimatedCircle
          {...circle}
          stroke={colors.saffron}
          strokeDasharray={[LENGTH, LENGTH]}
          animatedProps={animatedProps}
        />
      </Svg>
      <WigglingBus />
      {/* Inside a drawn ring of fixed size, so it stays its size; the dialog title says the same. */}
      {reduceMotion ? (
        <Text maxFontSizeMultiplier={1} style={[typeFor(type.ringTime, text), styles.text]}>
          {text}
        </Text>
      ) : (
        <RollingNumber value={text} tabular maxScale={1} style={[type.ringTime, styles.text]} />
      )}
    </View>
  );
}

function WigglingBus() {
  const beat = Math.floor(useNow(WIGGLE_EVERY) / WIGGLE_EVERY);
  return (
    <Wiggle trigger={beat}>
      <View style={styles.bus}>
        <Icon name="bus" size={20} color={colors.ink} />
      </View>
    </Wiggle>
  );
}

const styles = StyleSheet.create({
  ring: { width: SIZE, height: SIZE, marginBottom: space[2], alignItems: 'center', paddingTop: 34 },
  // Empties clockwise from the top.
  arc: { position: 'absolute', left: 0, top: 0, transform: [{ rotate: '-90deg' }] },
  bus: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
    backgroundColor: colors.saffron,
  },
  text: { marginTop: 2, color: colors.ink },
});
