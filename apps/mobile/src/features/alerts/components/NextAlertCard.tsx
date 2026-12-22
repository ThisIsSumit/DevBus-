import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AnimatedPressable, usePressScale, Wiggle } from '@/components/motion';
import { Icon } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { useNow } from '@/hooks/useNow';
import { typeFor } from '@/theme/hindi';
import { colors, radii, type } from '@/theme/tokens';

const WIGGLE_EVERY = 3600;

type NextAlertCardProps = {
  /** "today" or "Monday" */
  day: string;
  clock: string;
  detail: string;
  /** Missing for a repeating alert, which has no bus to open yet. */
  onPress?: () => void;
};

export function NextAlertCard({ day, clock, detail, onPress }: NextAlertCardProps) {
  const { t } = useTranslation();
  const press = usePressScale();
  const heading = t('alerts.next', { day });
  const title = t('alerts.buzzAt', { clock });

  return (
    <AnimatedPressable
      accessible
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={`${heading}. ${title}. ${detail}`}
      accessibilityHint={onPress ? t('alerts.openBus') : undefined}
      disabled={!onPress}
      onPress={onPress}
      {...press.handlers}
      style={[styles.card, press.style]}
    >
      <View style={styles.tile}>
        <WigglingBell />
      </View>
      <View style={styles.text}>
        <Text style={[typeFor(type.overline, heading), styles.muted]}>{heading.toUpperCase()}</Text>
        <Text style={[typeFor(type.cardTitle, title), styles.title]}>{title}</Text>
        <Text style={[typeFor(type.cardDetail, detail), styles.muted, styles.detail]}>
          {detail}
        </Text>
      </View>
      {onPress ? <Icon name="chevronRight" color={colors.surface} /> : null}
    </AnimatedPressable>
  );
}

function WigglingBell() {
  const beat = Math.floor(useNow(WIGGLE_EVERY) / WIGGLE_EVERY);
  return (
    <Wiggle trigger={beat}>
      <Icon name="bell" color={colors.ink} />
    </Wiggle>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: 119,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 18,
    paddingLeft: 18,
    paddingRight: 17,
    borderRadius: radii.hero,
    backgroundColor: colors.pine,
  },
  tile: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.control,
    backgroundColor: colors.saffron,
  },
  text: { flex: 1, paddingTop: 3.7 },
  title: { marginTop: 1, color: colors.surface },
  detail: { marginTop: -0.7 },
  muted: { color: colors.onPineMuted },
});
