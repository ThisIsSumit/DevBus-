import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { AnimatedPressable, usePressScale } from '@/components/motion';
import { colors, minTouchTarget, radii } from '@/theme/tokens';

import { Icon, type IconName } from './Icon';

const variants = {
  /** No background: back arrows on paper. */
  plain: { backgroundColor: 'transparent' },
  /** White circle, over maps. */
  surface: { backgroundColor: colors.surface },
  /** White circle with a hairline, on paper. */
  outlined: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  /** Pale green circle, inside a field. */
  mint: { backgroundColor: colors.mint },
  /** Sheet close button. */
  well: { backgroundColor: colors.well },
} as const satisfies Record<string, ViewStyle>;

type IconButtonProps = {
  icon: IconName;
  accessibilityLabel: string;
  onPress: () => void;
  variant?: keyof typeof variants;
  /** Circle diameter. Below 44 the touch area is still 44. */
  size?: number;
  color?: string;
  iconSize?: number;
  style?: StyleProp<ViewStyle>;
};

export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  variant = 'plain',
  size = minTouchTarget,
  color = colors.ink,
  iconSize = 22,
  style,
}: IconButtonProps) {
  const press = usePressScale();

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={Math.max(0, (minTouchTarget - size) / 2)}
      onPress={onPress}
      {...press.handlers}
      style={[styles.circle, { width: size, height: size }, variants[variant], style, press.style]}
    >
      <Icon name={icon} color={color} size={iconSize} />
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill },
});
