import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { RollingNumber } from '@/components/motion';
import { typeFor } from '@/theme/hindi';
import { colors, type } from '@/theme/tokens';

import { Text } from './Text';

type EtaTextProps =
  /** clock is the arrival time, "09:42". */
  | { variant: 'live' | 'lowConfidence'; minutes: number; clock: string }
  | { variant: 'scheduled'; clock: string };

/** Right-aligned, for the end of a bus card. */
export function EtaText(props: EtaTextProps) {
  const { t } = useTranslation();
  if (props.variant === 'scheduled') {
    return (
      <Text
        accessibilityLabel={t('eta.scheduledLabel', { clock: props.clock })}
        style={styles.scheduled}
      >
        {props.clock}
      </Text>
    );
  }

  const { variant, minutes, clock } = props;
  const low = variant === 'lowConfidence';
  const label = t(low ? 'eta.lowConfidenceLabel' : 'eta.liveLabel', { minutes, clock });
  const unit = t('eta.min');

  return (
    <View accessible accessibilityLabel={label} style={styles.eta}>
      <View style={styles.number}>
        <RollingNumber value={low ? `~${minutes}` : minutes} style={styles.minutes} />
        <Text style={[typeFor(type.minutesUnit, unit), styles.unit]}>{unit}</Text>
      </View>
      <Text style={styles.clock}>{clock}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  eta: { alignItems: 'flex-end' },
  number: { flexDirection: 'row', alignItems: 'flex-end', gap: 3 },
  minutes: { ...type.minutes, color: colors.ink },
  // Lifts "min" onto the big number's baseline.
  unit: { color: colors.ink, marginBottom: 1.3 },
  clock: { ...type.time, color: colors.muted, marginTop: -1.2 },
  scheduled: { ...type.clockSmall, color: colors.ink },
});
