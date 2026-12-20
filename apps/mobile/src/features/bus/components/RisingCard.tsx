import { useEffect, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { springs } from '@/theme/motion';
import { colors, radii } from '@/theme/tokens';

/** The spring first lifts the card a little too high. This much paper below it hides the gap. */
const SPARE = 80;

/** Springs up from below the screen when it appears. */
export function RisingCard({ top, children }: { top: number; children: ReactNode }) {
  const { height } = useWindowDimensions();
  const offset = useSharedValue(height - top);

  useEffect(() => {
    offset.set(withSpring(0, springs.sheet));
  }, [offset]);

  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ translateY: offset.get() }] }));

  return (
    <Animated.View style={[styles.card, { top }, animatedStyle]}>
      {children}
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
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    backgroundColor: colors.paper,
  },
  spare: {
    position: 'absolute',
    top: '100%',
    left: 0,
    right: 0,
    height: SPARE,
    backgroundColor: colors.paper,
  },
});
