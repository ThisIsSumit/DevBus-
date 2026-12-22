import type { DutyTrip, Route } from '@devbus/shared';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { StatusPill } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { useLanguage } from '@/i18n';
import { typeFor } from '@/theme/hindi';
import { colors, radii, type } from '@/theme/tokens';

type DutyTripRowProps = { trip: DutyTrip; route: Route; onDuty: boolean };

export function DutyTripRow({ trip, route, onDuty }: DutyTripRowProps) {
  const { t } = useTranslation();
  const language = useLanguage();
  const [from, to] =
    trip.direction === 'outbound' ? [route.start, route.end] : [route.end, route.start];
  const name = t('home.through', { from: from[language], to: to[language] });

  return (
    <View accessible style={styles.row}>
      <Text style={styles.time}>{trip.departTime}</Text>
      <Text style={[typeFor(type.dutyTrip, name), styles.name]}>{name}</Text>
      {/* Off duty, nobody can see this bus. */}
      <StatusPill status={trip.status === 'live' && !onDuty ? 'notShared' : trip.status} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 51,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.control,
    backgroundColor: colors.surface,
  },
  time: { ...type.tripTime, minWidth: 60, marginTop: 1, color: colors.ink },
  name: { flex: 1, marginRight: 8, color: colors.ink },
});
