import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { colors, radii } from '@/theme/tokens';

/** Half a breath: from full to faint, then back again. */
const BREATH_MS = 900;
const FAINT = 0.5;

type SkeletonProps = { children: ReactNode; style?: StyleProp<ViewStyle> };

/**
 * Stands in for a screen's content while it loads, in the same places. It breathes slowly; with
 * Reduce Motion on it stays still. Screen readers hear "Loading" once, not every bar.
 */
export function Skeleton({ children, style }: SkeletonProps) {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (reduceMotion) return;
    opacity.set(
      withRepeat(
        withTiming(FAINT, { duration: BREATH_MS, easing: Easing.inOut(Easing.quad) }),
        -1,
        true,
      ),
    );
  }, [opacity, reduceMotion]);

  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.get() }));

  return (
    <Animated.View
      accessible
      accessibilityLabel={t('state.loading')}
      accessibilityState={{ busy: true }}
      style={[style, animatedStyle]}
    >
      {children}
    </Animated.View>
  );
}

type BoneProps = {
  width?: DimensionValue;
  height: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
};

/** One grey shape of a skeleton: a line of text, an icon tile, a number. */
export function Bone({ width = '100%', height, radius = radii.pill, style }: BoneProps) {
  return <View style={[styles.bone, { width, height, borderRadius: radius }, style]} />;
}

/** A white card with the border real cards have, for bones to sit on. */
export function BoneCard({ children, style }: SkeletonProps) {
  return <View style={[styles.card, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  bone: { backgroundColor: colors.neutral },
  card: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
});

/** A ListRow card while it loads: icon tile, title and subtitle, and a time on the right. */
export function RowBones({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <BoneCard style={[rowStyles.row, style]}>
      <Bone width={42} height={42} radius={radii.tile} />
      <View style={rowStyles.text}>
        <Bone width="70%" height={14} />
        <Bone width="45%" height={11} />
      </View>
      <Bone width={46} height={22} radius={radii.label} />
    </BoneCard>
  );
}

const rowStyles = StyleSheet.create({
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  text: { flex: 1, gap: 8 },
});
