import { useEffect } from 'react';
import {
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { haptics } from '@/lib/haptics';
import { springs, timings } from '@/theme/motion';
import { colors } from '@/theme/tokens';

/** A newly picked card dips to this size, then springs back. */
const DIP = 0.92;

/** Look and feel of a card that is one of several choices: green when picked, with a spring. */
export function useOptionCard(selected: boolean, onSelect: () => void) {
  const reduceMotion = useReducedMotion();
  const target = selected ? 1 : 0;
  const tint = useSharedValue(target);
  const scale = useSharedValue(1);

  useEffect(() => {
    tint.set(withTiming(target, timings.base));
  }, [target, tint]);

  const style = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
    borderColor: interpolateColor(tint.get(), [0, 1], [colors.line, colors.pine]),
    backgroundColor: interpolateColor(tint.get(), [0, 1], [colors.surface, colors.mint]),
  }));

  const select = () => {
    if (selected) return;
    haptics.selection();
    if (!reduceMotion) {
      scale.set(withSequence(withTiming(DIP, timings.fast), withSpring(1, springs.sheet)));
    }
    onSelect();
  };

  return { style, select };
}
