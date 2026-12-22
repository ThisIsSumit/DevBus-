import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { Switch } from '@/components/ui';
import { MAX_FONT_SCALE } from '@/components/ui/Text';
import { typeFor } from '@/theme/hindi';
import { timings } from '@/theme/motion';
import { colors, radii, type } from '@/theme/tokens';

type DutyCardProps = { onDuty: boolean; onChange: (onDuty: boolean) => void };

/** Pine while on duty, white while off. */
export function DutyCard({ onDuty, onChange }: DutyCardProps) {
  const { t } = useTranslation();
  const target = onDuty ? 1 : 0;
  const on = useSharedValue(target);

  useEffect(() => {
    on.set(withTiming(target, timings.enter));
  }, [on, target]);

  const cardStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(on.get(), [0, 1], [colors.surface, colors.pine]),
    borderColor: interpolateColor(on.get(), [0, 1], [colors.line, colors.pine]),
  }));
  const headingStyle = useAnimatedStyle(() => ({
    color: interpolateColor(on.get(), [0, 1], [colors.muted, colors.onPineMuted]),
  }));
  const titleStyle = useAnimatedStyle(() => ({
    color: interpolateColor(on.get(), [0, 1], [colors.ink, colors.surface]),
  }));
  const detailStyle = useAnimatedStyle(() => ({
    color: interpolateColor(on.get(), [0, 1], [colors.soft, colors.onPineBody]),
  }));

  const heading = t('conductor.verified');
  const title = t(onDuty ? 'conductor.on' : 'conductor.off');
  const detail = t(onDuty ? 'conductor.onDetail' : 'conductor.offDetail');

  return (
    <Animated.View style={[styles.card, cardStyle]}>
      <View style={styles.top}>
        <View style={styles.text}>
          <Animated.Text
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={[typeFor(type.overline, heading), headingStyle]}
          >
            {heading.toUpperCase()}
          </Animated.Text>
          <Animated.Text
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            accessibilityRole="header"
            style={[typeFor(type.onDuty, title), styles.title, titleStyle]}
          >
            {title}
          </Animated.Text>
        </View>
        <Switch
          size="lg"
          onColor={colors.saffron}
          value={onDuty}
          onValueChange={onChange}
          accessibilityLabel={t('conductor.on')}
        />
      </View>
      <Animated.Text
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        style={[typeFor(type.stop, detail), styles.detail, detailStyle]}
      >
        {detail}
      </Animated.Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: 145,
    paddingHorizontal: 19,
    paddingTop: 19.6,
    paddingBottom: 18,
    borderWidth: 1,
    borderRadius: radii.duty,
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  text: { flex: 1 },
  title: { marginTop: 2 },
  // Two lines either way, so the cards below stay where they are.
  detail: { minHeight: 40, marginTop: 14 },
});
