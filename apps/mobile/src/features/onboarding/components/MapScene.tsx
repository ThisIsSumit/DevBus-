import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { svgPathProperties } from 'svg-path-properties';

import { DrawPath, PopIn, PulseRing } from '@/components/motion';
import { BusMarker } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { typeFor } from '@/theme/hindi';
import { durations, timings } from '@/theme/motion';
import { colors, radii, type } from '@/theme/tokens';

import { SCENE, type SceneProps } from './scene';

/** Traced from 02-onboarding-1.png, in points from the card's top left corner. */
const ROUTE = 'M20 250C80 240 90 170 160 170S260 120 300 40';
const HILL = 'M0 74C71 60 127 108 201 80S294 53 320 61';
const HILL_SOFT = 'M0 196C74 187 147 228 220 200S298 180 320 189';

const DOT = 7;
const BUSES_AT = 600;
const CHIP_AT = 900;

/**
 * `rest` is the bus's place in the PNG, as a fraction of the route. It glides between
 * `from` and `to`, and `lift` points above the line. The ranges never overlap.
 */
const buses = [
  { label: 'onboarding.scene.firstBus', size: 34, rest: 0.295, from: 0.1, to: 0.4, lift: 12 },
  { label: 'onboarding.scene.secondBus', size: 30, rest: 0.754, from: 0.58, to: 0.92, lift: 10.5 },
].map((bus) => ({ ...bus, track: sampleRoute(bus.from, bus.to, bus.lift) }));

type Bus = (typeof buses)[number];

export function MapScene({ playing }: SceneProps) {
  const { t } = useTranslation();
  const live = t('onboarding.scene.live', { n: buses.length });
  return (
    <View style={styles.card}>
      <Svg width={SCENE.width} height={SCENE.height} style={styles.layer} fill="none">
        <Path d={HILL} stroke={colors.mapHill} strokeWidth={18} />
        <Path d={HILL_SOFT} stroke={colors.mapHillSoft} strokeWidth={16} />
        {playing ? (
          <>
            <DrawPath d={ROUTE} stroke={colors.surface} strokeWidth={14} strokeLinecap="round" />
            <DrawPath d={ROUTE} stroke={colors.pine} strokeWidth={4} strokeLinecap="round" />
          </>
        ) : null}
      </Svg>
      {playing ? (
        <>
          <PopIn delay={durations.draw / 2} style={styles.stop}>
            <Svg width={22} height={22}>
              <Circle cx={11} cy={11} r={11} fill={colors.surface} />
              <Circle cx={11} cy={11} r={7} fill={colors.sky} />
            </Svg>
          </PopIn>
          {buses.map((bus) => (
            <GlidingBus key={bus.label} bus={bus} />
          ))}
          <PopIn delay={CHIP_AT} style={styles.chip}>
            <PulseRing color={colors.liveDot} size={DOT}>
              <View style={styles.dot} />
            </PulseRing>
            <Text style={[typeFor(chipText, live), styles.chipColor]}>{live}</Text>
          </PopIn>
        </>
      ) : null}
    </View>
  );
}

function GlidingBus({ bus }: { bus: Bus }) {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const { from, to, rest, track, size } = bus;
  const start = (rest - from) / (to - from);
  const progress = useSharedValue(start);

  useEffect(() => {
    if (reduceMotion) return;
    const leg = (distance: number) => ({
      ...timings.glide,
      duration: durations.glide * distance,
    });
    // Out to the far end, back to the near end, then home to where it started.
    progress.set(
      withDelay(
        BUSES_AT + durations.popOut,
        withRepeat(
          withSequence(
            withTiming(1, leg(1 - start)),
            withTiming(0, leg(1)),
            withTiming(start, leg(start)),
          ),
          -1,
        ),
      ),
    );
    return () => cancelAnimation(progress);
  }, [progress, reduceMotion, start]);

  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: interpolate(progress.get(), track.at, track.x) - size / 2 },
      { translateY: interpolate(progress.get(), track.at, track.y) - size / 2 },
    ],
  }));

  return (
    <Animated.View style={[styles.layer, style]}>
      <PopIn delay={BUSES_AT}>
        <BusMarker size={size} accessibilityLabel={t(bus.label)} />
      </PopIn>
    </Animated.View>
  );
}

/** Marker centres at even steps along part of the route. */
function sampleRoute(from: number, to: number, lift: number) {
  const steps = 24;
  const route = new svgPathProperties(ROUTE);
  const length = route.getTotalLength();
  const points = Array.from({ length: steps + 1 }, (_, step) => {
    const at = step / steps;
    const point = route.getPropertiesAtLength(length * (from + (to - from) * at));
    return { at, x: point.x + point.tangentY * lift, y: point.y - point.tangentX * lift };
  });
  return {
    at: points.map((point) => point.at),
    x: points.map((point) => point.x),
    y: points.map((point) => point.y),
  };
}

const styles = StyleSheet.create({
  card: {
    ...SCENE,
    overflow: 'hidden',
    borderRadius: radii.sheet,
    backgroundColor: colors.mapGround,
  },
  layer: { position: 'absolute', left: 0, top: 0 },
  stop: { position: 'absolute', left: 149, top: 159 },
  chip: {
    position: 'absolute',
    left: 16,
    top: 16,
    minHeight: 29,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
  },
  dot: { width: DOT, height: DOT, borderRadius: radii.pill, backgroundColor: colors.liveDot },
  chipColor: { color: colors.liveText },
});

const chipText = { ...type.badge, letterSpacing: 0.2 };
