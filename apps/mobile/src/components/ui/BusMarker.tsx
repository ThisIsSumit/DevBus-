import { StyleSheet, View } from 'react-native';

import { PulseRing } from '@/components/motion';
import { colors, radii } from '@/theme/tokens';

import { Icon } from './Icon';

const BORDER = 3;

type BusMarkerProps = {
  /** Shared by a single rider: dashed outline instead of solid saffron. */
  lowConfidence?: boolean;
  /** Full diameter including the white border: 34 on Home, 36 on the live bus screen. */
  size?: number;
  /** Off on the real map, which draws the ring itself. */
  pulse?: boolean;
  /** e.g. "Bus from Una, 7 min away, live" */
  accessibilityLabel: string;
};

export function BusMarker({
  lowConfidence = false,
  size = 34,
  pulse = true,
  accessibilityLabel,
}: BusMarkerProps) {
  const disc = (
    <View style={[styles.border, { width: size, height: size }]}>
      <View style={[styles.fill, lowConfidence && styles.low]}>
        <Icon
          name="bus"
          size={Math.round(size * 0.5)}
          color={lowConfidence ? colors.liveText : colors.ink}
        />
      </View>
    </View>
  );
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel}>
      {pulse ? (
        <PulseRing color={busRingColor(lowConfidence)} size={size}>
          {disc}
        </PulseRing>
      ) : (
        disc
      )}
    </View>
  );
}

export const busRingColor = (lowConfidence: boolean) =>
  lowConfidence ? colors.liveBorder : colors.saffron;

const styles = StyleSheet.create({
  border: { padding: BORDER, borderRadius: radii.pill, backgroundColor: colors.surface },
  fill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
    backgroundColor: colors.saffron,
  },
  low: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.liveBorder,
    backgroundColor: colors.liveTint,
  },
});
