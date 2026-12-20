import { useCallback } from 'react';
import { Pressable } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { springs } from '@/theme/motion';

const PRESSED = 0.97;

export const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * const press = usePressScale();
 * <AnimatedPressable {...press.handlers} style={[styles.button, press.style]} />
 */
export function usePressScale() {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);

  const onPressIn = useCallback(() => {
    if (!reduceMotion) scale.set(withSpring(PRESSED, springs.press));
  }, [reduceMotion, scale]);

  const onPressOut = useCallback(() => {
    if (!reduceMotion) scale.set(withSpring(1, springs.press));
  }, [reduceMotion, scale]);

  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  return { style, handlers: { onPressIn, onPressOut } };
}
