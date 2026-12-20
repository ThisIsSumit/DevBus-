import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { timings } from '@/theme/motion';
import { colors, radii } from '@/theme/tokens';

import { DOT_STEP, timeline } from '../timeline';

const DIMMED = 0.3;

/** Blink one after another. With Reduce Motion on, they stay lit. */
export function LoadingDots() {
  return (
    <View style={styles.row}>
      {[0, 1, 2].map((index) => (
        <Dot key={index} delay={timeline.dots + index * DOT_STEP} />
      ))}
    </View>
  );
}

function Dot({ delay }: { delay: number }) {
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (reduceMotion) return;
    opacity.set(withDelay(delay, withRepeat(withTiming(DIMMED, timings.blink), -1, true)));
    return () => cancelAnimation(opacity);
  }, [delay, opacity, reduceMotion]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return <Animated.View style={[styles.dot, style]} />;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: radii.pill, backgroundColor: colors.surface },
});
