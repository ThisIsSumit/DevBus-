import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { AnimatedPressable, usePressScale } from '@/components/motion';
import { typeFor } from '@/theme/hindi';
import { colors, radii, space, type } from '@/theme/tokens';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

const variants = {
  primary: { background: colors.pine, label: colors.surface, border: colors.pine },
  secondary: { background: 'transparent', label: colors.ink, border: colors.control },
  dark: { background: colors.ink, label: colors.surface, border: colors.ink },
  /** On pine screens. */
  onPine: { background: colors.surface, label: colors.pine, border: colors.surface },
  onPineOutline: { background: 'transparent', label: colors.surface, border: colors.pineMint },
  saffron: { background: colors.saffron, label: colors.ink, border: colors.saffron },
} as const;

const sizes = {
  44: { radius: radii.control, padding: space[4], label: type.buttonSmall },
  54: { radius: radii.control, padding: space[5], label: type.buttonMedium },
  56: { radius: radii.card, padding: 25, label: type.button },
} as const;

type ButtonProps = {
  label: string;
  onPress: () => void;
  /** saffron is for live-bus actions only. */
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
  shape?: 'rounded' | 'pill';
  iconLeft?: IconName;
  iconRight?: IconName;
  /** The smaller, heavier label used in dialogs and on "New alert". */
  compactLabel?: boolean;
  disabled?: boolean;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 56,
  shape = 'rounded',
  iconLeft,
  iconRight,
  compactLabel = false,
  disabled = false,
  accessibilityHint,
  style,
}: ButtonProps) {
  const press = usePressScale();
  const tone = variants[variant];
  const metrics = sizes[size];

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      {...press.handlers}
      style={[
        styles.button,
        {
          minHeight: size,
          paddingHorizontal: metrics.padding,
          borderRadius: shape === 'pill' ? radii.pill : metrics.radius,
          backgroundColor: tone.background,
          borderColor: tone.border,
        },
        disabled && styles.disabled,
        style,
        press.style,
      ]}
    >
      {iconLeft ? <Icon name={iconLeft} color={tone.label} size={20} /> : null}
      <Text
        style={[
          typeFor(compactLabel ? type.buttonCompact : metrics.label, label),
          { color: tone.label, textAlign: 'center' },
        ]}
      >
        {label}
      </Text>
      {iconRight ? (
        <View style={styles.iconRight}>
          <Icon name={iconRight} color={tone.label} size={20} />
        </View>
      ) : null}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
    borderWidth: 1,
  },
  iconRight: { marginHorizontal: -1 },
  disabled: { opacity: 0.5 },
});
