import { useEffect, useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { Text } from '@/components/ui/Text';
import { typeFor } from '@/theme/hindi';
import { springs, timings } from '@/theme/motion';
import { colors, radii, space, type } from '@/theme/tokens';

import { formatKm } from '../progress';

const KNOB = 20;

type TripProgressCardProps = {
  from: string;
  /** The end of the bar: the town, or your stop when you get off on the way. */
  to: string;
  stopName: string;
  /** 0 to 1 */
  part: number;
  /** Metres to your stop. */
  left: number;
};

export function TripProgressCard({ from, to, stopName, part, left }: TripProgressCardProps) {
  const { t } = useTranslation();
  const km = t('share.km', { n: formatKm(left) });
  const leftText = t('share.left');
  const stops = t('share.stopsThere');
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Text style={[typeFor(type.link, from), styles.town]}>{from}</Text>
        <Text style={[typeFor(type.link, to), styles.town, styles.end]}>{to}</Text>
      </View>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={t('share.progressLabel', { from, to, km })}
        accessibilityValue={{ min: 0, max: 100, now: Math.round(part * 100) }}
      >
        <Bar part={part} />
      </View>
      <View style={[styles.row, styles.bottom]}>
        <View style={styles.drop}>
          <Text style={[typeFor(type.promiseDetail, stopName), styles.soft]}>
            <Trans
              i18nKey="share.drop"
              values={{ stop: stopName }}
              components={{
                b: <Text style={[typeFor(type.link, stopName), styles.white]} />,
              }}
            />
          </Text>
          <Text style={[typeFor(type.promiseDetail, stops), styles.soft]}>{stops}</Text>
        </View>
        <View style={styles.km}>
          <Text style={[typeFor(type.clockSmall, km), styles.white]}>{km}</Text>
          <Text style={[typeFor(type.place, leftText), styles.soft]}>{leftText}</Text>
        </View>
      </View>
    </View>
  );
}

/** Fills with a spring when it appears, then follows the bus. */
function Bar({ part }: { part: number }) {
  const [width, setWidth] = useState(0);
  const filled = useRef(false);
  const place = useSharedValue(0);

  useEffect(() => {
    if (width === 0) return;
    const target = part * width;
    place.set(
      filled.current ? withTiming(target, timings.glide) : withSpring(target, springs.sheet),
    );
    filled.current = true;
  }, [part, place, width]);

  const fillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: place.get() - width }],
  }));
  const knobStyle = useAnimatedStyle(() => ({ transform: [{ translateX: place.get() }] }));

  return (
    <View style={styles.bar} onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
      <View style={styles.track}>
        <Animated.View style={[styles.fill, fillStyle]} />
      </View>
      <Animated.View style={[styles.knob, knobStyle]} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: space[4],
    borderRadius: radii.banner,
    backgroundColor: colors.pineDark,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: space[3] },
  bottom: { alignItems: 'flex-end' },
  white: { color: colors.surface },
  soft: { color: colors.onPineMuted },
  town: { flexShrink: 1, color: colors.surface },
  end: { textAlign: 'right' },
  bar: { height: KNOB, justifyContent: 'center', marginTop: 6, marginBottom: 6 },
  track: {
    height: 8,
    overflow: 'hidden',
    borderRadius: radii.pill,
    backgroundColor: colors.pineTrack,
  },
  fill: { flex: 1, backgroundColor: colors.saffron },
  knob: {
    position: 'absolute',
    left: -KNOB / 2,
    width: KNOB,
    height: KNOB,
    borderWidth: 3,
    borderColor: colors.surface,
    borderRadius: radii.pill,
    backgroundColor: colors.saffron,
  },
  drop: { flex: 1 },
  km: { alignItems: 'flex-end' },
});
