import { useEffect } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { haptics } from '@/lib/haptics';
import { springs, timings } from '@/theme/motion';
import { colors, minTouchTarget, radii } from '@/theme/tokens';

const sizes = {
  md: { width: 52, height: 32, knob: 24, inset: 4 },
  /** Beside the bell on the live bus screen. */
  sm: { width: 46, height: 28, knob: 22, inset: 3 },
  /** On the conductor's duty panel. */
  lg: { width: 72, height: 42, knob: 32, inset: 5 },
} as const;

type SwitchProps = {
  value: boolean;
  onValueChange: (value: boolean) => void;
  accessibilityLabel: string;
  disabled?: boolean;
  size?: keyof typeof sizes;
  /** Track colour when on. Saffron only for putting a bus live. */
  onColor?: typeof colors.pine | typeof colors.saffron;
};

/** With Reduce Motion on, the knob jumps: see `reduceMotion` in theme/motion. */
export function Switch({
  value,
  onValueChange,
  accessibilityLabel,
  disabled = false,
  size = 'md',
  onColor = colors.pine,
}: SwitchProps) {
  const { width, height, knob: diameter, inset } = sizes[size];
  const travel = width - diameter - inset * 2;
  const target = value ? 1 : 0;
  const knob = useSharedValue(target);
  // Separate from the knob, so the colour does not overshoot with the spring.
  const track = useSharedValue(target);

  useEffect(() => {
    knob.set(withSpring(target, springs.sheet));
    track.set(withTiming(target, timings.base));
  }, [knob, target, track]);

  const knobStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: knob.get() * travel }],
  }));
  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(track.get(), [0, 1], [colors.control, onColor]),
  }));

  const toggle = () => {
    haptics.selection();
    onValueChange(!value);
  };

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      hitSlop={(minTouchTarget - height) / 2}
      onPress={toggle}
      style={disabled && styles.disabled}
    >
      <Animated.View style={[styles.track, { width, height, padding: inset }, trackStyle]}>
        <Animated.View style={[styles.knob, { width: diameter, height: diameter }, knobStyle]} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: { borderRadius: radii.pill },
  knob: { borderRadius: radii.pill, backgroundColor: colors.surface },
  disabled: { opacity: 0.5 },
});
