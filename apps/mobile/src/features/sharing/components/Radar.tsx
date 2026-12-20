import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { PulseRing } from '@/components/motion';
import { Icon } from '@/components/ui';
import { durations, timings } from '@/theme/motion';
import { colors, radii } from '@/theme/tokens';

const SIZE = 254;
/** PulseRing grows to 2.6 times its size, so the rings end at the edge. */
const PULSE = SIZE / 2.6;
const RINGS = [0, 1, 2];
const BOB = 5;

/** Rings leave the bus while it is shared. Paused, or with Reduce Motion on, one ring stays. */
export function Radar({ active }: { active: boolean }) {
  const reduceMotion = useReducedMotion();
  const moving = active && !reduceMotion;
  const bus = (
    <View style={[styles.bus, !active && styles.paused]}>
      <Icon name="busFront" size={40} color={colors.ink} />
    </View>
  );
  return (
    <View style={styles.area}>
      <View style={styles.disc} />
      {moving ? (
        RINGS.map((ring) => (
          <PulseRing
            key={ring}
            color={colors.pineMint}
            size={PULSE}
            opacity={1}
            delay={(ring * durations.pulse) / RINGS.length}
            style={styles.ring}
          />
        ))
      ) : (
        <View style={[styles.ring, styles.stillRing]} />
      )}
      {moving ? <Bobbing>{bus}</Bobbing> : bus}
    </View>
  );
}

function Bobbing({ children }: { children: ReactNode }) {
  const offset = useSharedValue(0);
  useEffect(() => {
    offset.set(withRepeat(withTiming(-BOB, timings.bob), -1, true));
  }, [offset]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: offset.get() }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  area: {
    width: SIZE,
    height: SIZE,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },
  disc: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: radii.pill,
    backgroundColor: colors.pineLight,
  },
  ring: { position: 'absolute' },
  stillRing: {
    width: SIZE,
    height: SIZE,
    borderWidth: 2,
    borderColor: colors.pineMint,
    borderRadius: radii.pill,
  },
  bus: {
    width: 96,
    height: 96,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 5,
    borderColor: colors.surface,
    borderRadius: radii.pill,
    backgroundColor: colors.saffron,
  },
  // Saffron is for live buses, and a paused one is not.
  paused: { backgroundColor: colors.control },
});
