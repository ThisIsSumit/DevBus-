import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { RollingNumber } from '@/components/motion';
import { Text } from '@/components/ui/Text';
import { useAnnounceEta } from '@/hooks/useAnnounceEta';
import { useNowUntil } from '@/hooks/useNowUntil';
import { formatClock, minutesUntil } from '@/lib/time';
import { typeFor } from '@/theme/hindi';
import { colors, space, type } from '@/theme/tokens';

import { formatCountdown } from '../trip';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

type CountdownProps = {
  /** "Arrives at your stop in" */
  label: string;
  stopName: string;
  /** Milliseconds since 1970. */
  time: number;
  /** "High confidence", for screen readers. */
  confidence: string;
  /** Low confidence: the number gets a "~". */
  approximate: boolean;
};

/** With Reduce Motion on it shows whole minutes, and nothing ticks. */
export function Countdown({ label, stopName, time, confidence, approximate }: CountdownProps) {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const now = useNowUntil(time, reduceMotion ? MINUTE : SECOND);
  const minutes = minutesUntil(time, now);
  const clock = formatClock(time);
  const left = reduceMotion ? String(minutes) : formatCountdown(time - now);
  const unit = t('eta.min');
  // Whole minutes, so it changes at most once a minute.
  const spoken = t('bus.arrivalLabel', { label, minutes, clock, stop: stopName, confidence });
  useAnnounceEta(spoken);

  return (
    <View accessible accessibilityLabel={spoken}>
      <Text style={[typeFor(type.label, label), styles.muted]}>{label}</Text>
      <View style={styles.row}>
        <View style={styles.left}>
          {/* 64 pt already; grown further it would push the arrival time off a small phone. */}
          <RollingNumber
            value={approximate ? `~${left}` : left}
            tabular
            maxScale={1}
            style={[styles.countdown, !reduceMotion && time - now >= HOUR && styles.hours]}
          />
          {reduceMotion ? (
            <Text style={[typeFor(type.clock, unit), styles.unit]}>{unit}</Text>
          ) : null}
        </View>
        <View style={styles.arrival}>
          <Text style={styles.clock}>{clock}</Text>
          <Text numberOfLines={1} style={[typeFor(type.place, stopName), styles.muted]}>
            {stopName}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  muted: { color: colors.muted },
  row: {
    marginTop: -2,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: space[3],
  },
  left: { flexDirection: 'row', alignItems: 'flex-end', gap: space[2] },
  countdown: { ...type.eta, color: colors.ink },
  /** "2:19:58" has to leave room for the arrival time. */
  hours: { ...type.ringMinutes, lineHeight: type.eta.lineHeight },
  unit: { color: colors.ink, marginBottom: 10 },
  arrival: { flexShrink: 1, alignItems: 'flex-end', paddingBottom: space[2] },
  clock: { ...type.clock, color: colors.ink },
});
