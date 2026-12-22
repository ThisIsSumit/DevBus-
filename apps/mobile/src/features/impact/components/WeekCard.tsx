import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { PopIn } from '@/components/motion';
import { Text } from '@/components/ui/Text';
import { typeFor } from '@/theme/hindi';
import { colors, radii, type } from '@/theme/tokens';

import type { WeekDay } from '../week';

const DOT = 34;
/** After the numbers have counted up. */
const TODAY_AT = 700;

export function WeekCard({ days }: { days: WeekDay[] }) {
  const { t } = useTranslation();
  const title = t('impact.week');
  const hint = t('impact.weekHint');
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={[typeFor(type.trip, title), styles.ink]}>
          {title}
        </Text>
        <Text style={[typeFor(type.meta, hint), styles.hint]}>{hint}</Text>
      </View>
      <View style={styles.days}>
        {days.map((day) => (
          <Day key={day.weekday} {...day} />
        ))}
      </View>
    </View>
  );
}

function Day({ weekday, shared, when }: WeekDay) {
  const { t } = useTranslation();
  const today = when === 'today';
  const letter = t(`weekday.${weekday}.letter`);
  const state = shared
    ? t('impact.shared')
    : when === 'past'
      ? t('impact.missed')
      : t('impact.open');
  return (
    <View
      accessible
      accessibilityLabel={`${t(`weekday.${weekday}.name`)}: ${state}`}
      style={styles.day}
    >
      {today && shared ? (
        <PopIn delay={TODAY_AT} style={[styles.dot, styles.today]}>
          {null}
        </PopIn>
      ) : (
        <View style={[styles.dot, shared ? styles.shared : styles.open]} />
      )}
      <Text
        style={[typeFor(today ? type.badge : type.place, letter), today ? styles.ink : styles.hint]}
      >
        {letter}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingTop: 14,
    paddingBottom: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between' },
  ink: { color: colors.ink },
  hint: { color: colors.muted },
  days: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 9 },
  day: { alignItems: 'center', gap: 4 },
  dot: { width: DOT, height: DOT, borderRadius: radii.pill },
  shared: { backgroundColor: colors.pine },
  today: { backgroundColor: colors.saffron },
  open: { borderWidth: 2, borderStyle: 'dashed', borderColor: colors.control },
});
