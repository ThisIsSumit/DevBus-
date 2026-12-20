import { useEffect } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { PulseRing } from '@/components/motion';
import { timings } from '@/theme/motion';
import { colors, radii } from '@/theme/tokens';

const END = 9;
const BUS = 10;
const HALO = 3;
const BUS_BOX = BUS + HALO * 2;
const PIXELS = PixelRatio.get();

type MiniRouteProps = {
  /** The bus on the line: 0 is the first town, 1 the last. */
  place?: number;
};

/** A route as a straight line. Give it the trip as `key`, so one bus never glides into another. */
export function MiniRoute({ place }: MiniRouteProps) {
  return (
    <View style={styles.row}>
      <View style={styles.track} />
      <View style={[styles.end, styles.first]} />
      <View style={[styles.end, styles.last]} />
      {place === undefined ? null : <BusDot place={place} />}
    </View>
  );
}

function BusDot({ place }: { place: number }) {
  const position = useSharedValue(place);

  useEffect(() => {
    position.set(withTiming(place, timings.glide));
  }, [place, position]);

  const road = useSharedValue(0);
  // In whole pixels: the dot crosses one in some seconds, and between them nothing is redrawn.
  const x = useDerivedValue(() => Math.round(position.get() * road.get() * PIXELS) / PIXELS);
  const animatedStyle = useAnimatedStyle(() => ({
    opacity: road.get() > 0 ? 1 : 0,
    transform: [{ translateX: x.get() }],
  }));

  return (
    <View style={styles.road} onLayout={(event) => road.set(event.nativeEvent.layout.width)}>
      <Animated.View style={[styles.bus, animatedStyle]}>
        <PulseRing color={colors.saffron} size={BUS}>
          <View style={styles.halo}>
            <View style={styles.dot} />
          </View>
        </PulseRing>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { height: END, justifyContent: 'center' },
  track: { height: 3, backgroundColor: colors.line },
  end: {
    position: 'absolute',
    width: END,
    height: END,
    borderRadius: radii.pill,
    backgroundColor: colors.pine,
  },
  first: { left: 0 },
  last: { right: 0 },
  // From the middle of one end to the middle of the other.
  road: { position: 'absolute', left: END / 2, right: END / 2, top: (END - BUS_BOX) / 2 - 0.5 },
  bus: { position: 'absolute', left: 0, width: BUS_BOX, marginLeft: -BUS_BOX / 2 },
  halo: { padding: HALO, borderRadius: radii.pill, backgroundColor: colors.surface },
  dot: { width: BUS, height: BUS, borderRadius: radii.pill, backgroundColor: colors.saffron },
});
