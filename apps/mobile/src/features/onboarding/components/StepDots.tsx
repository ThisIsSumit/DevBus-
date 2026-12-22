import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  type SharedValue,
} from 'react-native-reanimated';

import { colors, radii } from '@/theme/tokens';

const DOT = 8;
const ACTIVE = 26;

type StepDotsProps = {
  count: number;
  page: number;
  /** In pages. The dots follow the finger during a swipe. */
  position: SharedValue<number>;
};

export function StepDots({ count, page, position }: StepDotsProps) {
  const { t } = useTranslation();
  return (
    <View
      accessible
      accessibilityLabel={t('onboarding.step', { n: page + 1, count })}
      accessibilityLiveRegion="polite"
      style={styles.row}
    >
      {Array.from({ length: count }, (_, index) => (
        <Dot key={index} index={index} position={position} />
      ))}
    </View>
  );
}

function Dot({ index, position }: { index: number; position: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const active = Math.max(0, 1 - Math.abs(position.get() - index));
    return {
      width: DOT + (ACTIVE - DOT) * active,
      backgroundColor: interpolateColor(active, [0, 1], [colors.control, colors.pine]),
    };
  });
  return <Animated.View style={[styles.dot, style]} />;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { height: DOT, borderRadius: radii.pill },
});
