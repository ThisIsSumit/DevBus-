import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { durations, timings } from '@/theme/motion';
import { colors } from '@/theme/tokens';

const PIECES = 36;
/** Saffron stays with live buses. */
const COLORS = [colors.pine, colors.pineMint, colors.sky, colors.sand, colors.hillMiddle];
const GRAVITY = 900;

type ConfettiProps = {
  /** Where it bursts from, from the top of the screen. */
  top: number;
};

/** One burst, then gone. Not shown with Reduce Motion on. */
export function Confetti({ top }: ConfettiProps) {
  const reduceMotion = useReducedMotion();
  const { width } = useWindowDimensions();
  const [over, setOver] = useState(false);
  const progress = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) return;
    progress.set(withTiming(1, timings.confetti));
    const timer = setTimeout(() => setOver(true), durations.confetti);
    return () => clearTimeout(timer);
  }, [progress, reduceMotion]);

  if (reduceMotion || over) return null;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.layer}
    >
      {Array.from({ length: PIECES }, (_, index) => (
        <Piece key={index} index={index} x={width / 2} y={top} progress={progress} />
      ))}
    </View>
  );
}

type PieceProps = { index: number; x: number; y: number; progress: SharedValue<number> };

function Piece({ index, x, y, progress }: PieceProps) {
  // Spread evenly by index, so no two bursts need random numbers.
  const across = (index / (PIECES - 1)) * 2 - 1;
  const speedX = across * 260;
  const speedY = -(340 + ((index * 73) % 260));
  const spin = 360 + ((index * 137) % 540);

  const style = useAnimatedStyle(() => {
    const seconds = (progress.get() * durations.confetti) / 1000;
    return {
      opacity: Math.min(1, (1 - progress.get()) * 4),
      transform: [
        { translateX: x + speedX * seconds },
        { translateY: y + speedY * seconds + (GRAVITY * seconds * seconds) / 2 },
        { rotate: `${spin * seconds}deg` },
      ],
    };
  });
  return (
    <Animated.View
      style={[styles.piece, { backgroundColor: COLORS[index % COLORS.length] }, style]}
    />
  );
}

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill, overflow: 'hidden', pointerEvents: 'none' },
  piece: { position: 'absolute', width: 8, height: 12, borderRadius: 2 },
});
