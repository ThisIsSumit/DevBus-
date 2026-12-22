import type { Impact, Route } from '@devbus/shared';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/Text';
import { useLanguage } from '@/i18n';
import { typeFor } from '@/theme/hindi';
import { colors, radii, type } from '@/theme/tokens';

type TripCompleteCardProps = Pick<Impact, 'lastTrip' | 'streakDays'> & { route?: Route };

export function TripCompleteCard({ lastTrip, streakDays, route }: TripCompleteCardProps) {
  const { t } = useTranslation();
  const language = useLanguage();

  const ends =
    route &&
    (lastTrip?.direction === 'outbound' ? [route.start, route.end] : [route.end, route.start]);
  const trip = ends?.map((place) => place[language]).join(' → ');
  const overline = lastTrip ? [t('impact.tripComplete'), trip].filter(Boolean).join(' · ') : '';

  const helped = lastTrip?.peopleHelped ?? 0;
  const headline = !lastTrip
    ? t('impact.noTrip')
    : helped === 0
      ? t('impact.helpedNobody')
      : helped === 1
        ? t('impact.helpedOne')
        : t('impact.helped', { n: helped });
  const streak = !lastTrip
    ? t('impact.noTripDetail')
    : streakDays === 1
      ? t('impact.streakOne')
      : streakDays > 1
        ? t('impact.streak', { n: streakDays })
        : undefined;

  return (
    <View style={styles.card}>
      <View style={[styles.blob, styles.blobTop]} />
      <View style={[styles.blob, styles.blobBottom]} />
      {overline ? (
        <Text style={[typeFor(type.overlineLarge, overline), styles.overline]}>{overline}</Text>
      ) : null}
      <Text style={[typeFor(type.display, headline), styles.ink]}>{headline}</Text>
      {streak ? <Text style={[typeFor(type.trip, streak), styles.streak]}>{streak}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: 195,
    overflow: 'hidden',
    paddingHorizontal: 18,
    paddingVertical: 18,
    borderRadius: radii.hero,
    backgroundColor: colors.saffron,
  },
  blob: { position: 'absolute', borderRadius: radii.pill, backgroundColor: colors.saffronSoft },
  blobTop: { top: -64, right: -55, width: 140, height: 140 },
  blobBottom: { bottom: -60, right: -17, width: 96, height: 96 },
  ink: { color: colors.ink },
  overline: { marginBottom: 4, color: colors.ink, textTransform: 'uppercase' },
  streak: { marginTop: 3, color: colors.ink },
});
