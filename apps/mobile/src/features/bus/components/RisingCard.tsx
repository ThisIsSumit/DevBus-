import { useEffect, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { springs } from '@/theme/motion';
import { colors, radii } from '@/theme/tokens';

import type { CardOrigin } from '../cardOrigin';

/** The spring first lifts the card a little too high. This much paper below it hides the gap. */
const SPARE = 80;

/**
 * below: springs up from below the screen. A CardOrigin: grows out of the row that was tapped, which
 * makes the row and the card one thing. none: already there, as when the bus has just been found.
 */
export type CardEnter = 'below' | 'none' | CardOrigin;

type RisingCardProps = { top: number; enter?: CardEnter; children: ReactNode };

/** With Reduce Motion on, the spring ends at once: see `springs` in theme/motion. */
export function RisingCard({ top, enter = 'below', children }: RisingCardProps) {
  const { width, height } = useWindowDimensions();
  const progress = useSharedValue(enter === 'none' ? 1 : 0);
  const origin = typeof enter === 'object' ? enter : undefined;

  useEffect(() => {
    progress.set(withSpring(1, springs.sheet));
  }, [progress]);

  const animatedStyle = useAnimatedStyle(() => {
    const part = progress.get();
    if (!origin) return { transform: [{ translateY: (1 - part) * (height - top) }] };
    const narrow = origin.width / width;
    return {
      // White like the row, then paper like the card.
      backgroundColor: interpolateColor(part, [0, 1], [colors.surface, colors.paper]),
      borderTopLeftRadius: interpolate(part, [0, 1], [radii.card, radii.sheet]),
      borderTopRightRadius: interpolate(part, [0, 1], [radii.card, radii.sheet]),
      transform: [
        { translateY: (1 - part) * (origin.y - top) },
        { translateX: (1 - part) * (origin.x + origin.width / 2 - width / 2) },
        // Never wider than the screen, even as the spring overshoots.
        { scaleX: Math.min(1, narrow + (1 - narrow) * part) },
      ],
    };
  });
  // The row's own words are gone at once; the card's come in as it settles.
  const contentStyle = useAnimatedStyle(() => ({
    opacity: origin ? interpolate(progress.get(), [0.35, 0.9], [0, 1], 'clamp') : 1,
  }));

  return (
    <Animated.View style={[styles.card, { top }, animatedStyle]}>
      <Animated.View style={[styles.content, contentStyle]}>{children}</Animated.View>
      <View style={styles.spare} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    transformOrigin: 'top',
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    backgroundColor: colors.paper,
  },
  content: { flex: 1 },
  spare: {
    position: 'absolute',
    top: '100%',
    left: 0,
    right: 0,
    height: SPARE,
    backgroundColor: colors.paper,
  },
});
