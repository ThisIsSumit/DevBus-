import { Pressable, StyleSheet, type StyleProp, type TextStyle } from 'react-native';

import { Text } from '@/components/ui/Text';
import { colors, minTouchTarget } from '@/theme/tokens';

type TextLinkProps = {
  label: string;
  onPress: () => void;
  /** Pass a `type` token. */
  style: StyleProp<TextStyle>;
  accessibilityHint?: string;
};

/** A link inside a line of text. Its 44 pt touch area does not push the lines apart. */
export function TextLink({ label, onPress, style, accessibilityHint }: TextLinkProps) {
  const lineHeight = StyleSheet.flatten(style)?.lineHeight ?? minTouchTarget;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      style={({ pressed }) => [
        styles.link,
        { marginVertical: (lineHeight - minTouchTarget) / 2 },
        pressed && styles.pressed,
      ]}
    >
      <Text style={[style, styles.text]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: { minWidth: minTouchTarget, minHeight: minTouchTarget, justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  text: { color: colors.pine },
});
