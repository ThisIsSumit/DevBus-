import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { FadeRise } from '@/components/motion';
import { typeFor } from '@/theme/hindi';
import { colors, radii, space, type } from '@/theme/tokens';

import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

const CIRCLE = 72;

type StateMessageProps = {
  icon: IconName;
  /** problem: something went wrong, drawn in the alert colour. */
  tone?: 'calm' | 'problem';
  title: string;
  detail?: string;
  /** The one thing to do about it. */
  action?: { label: string; onPress: () => void };
  style?: StyleProp<ViewStyle>;
};

/** An empty list or a failed load: what happened, and one clear way on. */
export function StateMessage({
  icon,
  tone = 'calm',
  title,
  detail,
  action,
  style,
}: StateMessageProps) {
  const problem = tone === 'problem';
  return (
    <FadeRise style={[styles.state, style]}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.circle, problem ? styles.sand : styles.mint]}
      >
        <Icon name={icon} size={32} color={problem ? colors.signal : colors.pine} />
      </View>
      <View
        accessible
        accessibilityRole={problem ? 'alert' : undefined}
        accessibilityLiveRegion={problem ? 'polite' : 'none'}
        style={styles.words}
      >
        <Text style={[typeFor(type.section, title), styles.ink, styles.centred]}>{title}</Text>
        {detail ? (
          <Text style={[typeFor(type.message, detail), styles.soft, styles.centred]}>{detail}</Text>
        ) : null}
      </View>
      {action ? (
        <Button
          label={action.label}
          size={54}
          compactLabel
          onPress={action.onPress}
          style={styles.action}
        />
      ) : null}
    </FadeRise>
  );
}

const styles = StyleSheet.create({
  state: { alignItems: 'center', gap: space[2], paddingHorizontal: space[6] },
  circle: {
    width: CIRCLE,
    height: CIRCLE,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space[2],
    borderRadius: radii.pill,
  },
  mint: { backgroundColor: colors.mint },
  sand: { backgroundColor: colors.sand },
  words: { gap: space[2] },
  ink: { color: colors.ink },
  soft: { color: colors.soft },
  centred: { textAlign: 'center' },
  action: { minWidth: 180, marginTop: space[3], paddingHorizontal: space[6] },
});
