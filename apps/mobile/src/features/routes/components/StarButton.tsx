import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { Icon } from '@/components/ui';
import { haptics } from '@/lib/haptics';
import { springs, timings } from '@/theme/motion';
import { colors, minTouchTarget } from '@/theme/tokens';

const SAVED_SCALE = 1.4;
const REMOVED_SCALE = 0.8;

type StarButtonProps = { routeName: string; saved: boolean; onToggle: () => void };

/** Pops when the route is saved, and dips when it is taken off the list. */
export function StarButton({ routeName, saved, onToggle }: StarButtonProps) {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  const toggle = () => {
    haptics.selection();
    if (!reduceMotion) {
      const peak = saved ? REMOVED_SCALE : SAVED_SCALE;
      scale.set(withSequence(withTiming(peak, timings.fast), withSpring(1, springs.sheet)));
    }
    onToggle();
  };

  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: saved }}
      accessibilityLabel={t('routes.save', { route: routeName })}
      onPress={toggle}
      style={styles.button}
    >
      <Animated.View style={animatedStyle}>
        <Icon
          name="star"
          size={24}
          color={saved ? colors.liveBorder : colors.starOff}
          fill={saved ? colors.saffron : undefined}
        />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: minTouchTarget,
    height: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
