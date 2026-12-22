import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, Switch } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { askToNotify } from '@/features/alerts/access';
import { DEFAULT_MINUTES } from '@/features/alerts/savedAlert';
import { removeTripAlert, setTripAlert, useTripAlert } from '@/features/alerts/tripAlerts';
import { useNowUntil } from '@/hooks/useNowUntil';
import { haptics } from '@/lib/haptics';
import { formatClock } from '@/lib/time';
import { typeFor } from '@/theme/hindi';
import { colors, radii, type } from '@/theme/tokens';

const MINUTE = 60_000;

type AlertCardProps = {
  tripId: string;
  routeId: string;
  stopId: string;
  /** When the bus reaches that stop, in milliseconds since 1970. */
  time: number;
};

export function AlertCard({ tripId, routeId, stopId, time }: AlertCardProps) {
  const { t } = useTranslation();
  const alert = useTripAlert(tripId, stopId);
  const minutes = alert?.minutesBefore ?? DEFAULT_MINUTES;
  const buzzAt = time - minutes * MINUTE;
  const tooLate = useNowUntil(buzzAt, MINUTE) >= buzzAt;

  const title = t('bus.alert', { n: minutes });
  const detail = tooLate
    ? t('bus.alertTooLate', { n: minutes })
    : alert
      ? t('bus.alertOn', { clock: formatClock(buzzAt) })
      : t('bus.alertOff');

  const toggle = () => {
    if (alert) return removeTripAlert({ tripId, stopId });
    setTripAlert({ tripId, routeId, stopId, minutesBefore: minutes, tellIfLate: true });
    askToNotify();
  };

  return (
    <Pressable
      // Screen readers use the switch; the rest of the card is only a larger place to tap.
      accessible={false}
      disabled={tooLate}
      onPress={() => {
        haptics.selection();
        toggle();
      }}
      style={styles.card}
    >
      <Icon name="bell" color={colors.pine} size={24} />
      <View style={styles.text}>
        <Text style={[typeFor(type.alert, title), styles.title]}>{title}</Text>
        <Text style={[typeFor(type.meta, detail), styles.detail]}>{detail}</Text>
      </View>
      <Switch
        size="sm"
        value={alert !== undefined}
        onValueChange={toggle}
        disabled={tooLate}
        accessibilityLabel={`${title}. ${detail}`}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 10,
    paddingLeft: 13,
    paddingRight: 14,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.control,
    backgroundColor: colors.surface,
  },
  text: { flex: 1 },
  title: { color: colors.ink },
  detail: { marginTop: -2, color: colors.muted },
});
