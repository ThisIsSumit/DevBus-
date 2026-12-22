import type { LiveBus, Route } from '@devbus/shared';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PixelRatio, Platform, StyleSheet, View } from 'react-native';
import { Circle, Marker } from 'react-native-maps';
import Animated, {
  interpolate,
  useAnimatedProps,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { PULSE_GROWTH, PULSE_LINE, PULSE_OPACITY } from '@/components/motion';
import { BusMarker, busRingColor, StopLabel } from '@/components/ui';
import { isLowConfidence } from '@/features/tracking/arrivals';
import { minutesSilent } from '@/features/tracking/silence';
import { useNow } from '@/hooks/useNow';
import { measure } from '@/lib/geo';
import { durations, easings, timings } from '@/theme/motion';
import { minTouchTarget, space } from '@/theme/tokens';

import { DRIVE_ON_S, drivenOn, useMapMotion } from '../mapMotion';

const AnimatedMarker = Animated.createAnimatedComponent(Marker);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const CENTER = { x: 0.5, y: 0.5 };
const BELOW = { x: 0.5, y: 0 };
/** A bus that has gone silent. */
const FADED = 0.45;
const CHECK_SILENCE_MS = 5000;
const SECOND = 1000;
/**
 * A longer gap between two updates, as after a stretch without signal, would turn the glide into a
 * race across the map: the bus is put at its new place instead, and drives on from there.
 */
const GLIDES_WITHIN_MS = 60_000;
/** When a bus slowed down more than it seemed, it waits for its new place up to this far ahead. */
const WAITS_WITHIN_M = 300;
const PIXELS = PixelRatio.get();
/** Android measures the line of a circle in pixels. */
const LINE_SCALE = Platform.OS === 'android' ? PIXELS : 1;
/** The bus is redrawn each time it has moved by this part of a pixel. */
const PART_OF_PIXEL = 0.5;
/** Pictures in one beat of the pulse: 25 a second. */
const RING_STEPS = 40;
/** By then the icon has been drawn, and the marker's picture can stay as it is. */
const DRAWN_AFTER = 1000;

/** Android keeps the first picture of a marker, so a bus that looks different needs a new one. */
export const busKey = (bus: LiveBus) => `${bus.position.tripId} ${isLowConfidence(bus)}`;

type GlidingBusProps = {
  bus: LiveBus;
  route: Route;
  accessibilityLabel: string;
  size?: number;
  onPress?: (bus: LiveBus) => void;
};

/**
 * Redrawn only when its own bus moved or changed how it looks: an update of one bus, or the clock
 * of the screen, leaves the others alone. Taps always reach the latest onPress.
 */
const sameBus = (before: GlidingBusProps, after: GlidingBusProps) =>
  before.bus.position === after.bus.position &&
  before.bus.direction === after.bus.direction &&
  before.route === after.route &&
  before.accessibilityLabel === after.accessibilityLabel &&
  before.size === after.size;

/**
 * Between updates the distance along the route glides, not the coordinates, so the bus follows
 * every bend of the road. It catches up with each update, then drives on at its own speed until the
 * next one is due, so it is never far behind the real bus. It never drives backwards for that.
 * After a minute without an update it fades, and says when it was last seen. The first update after
 * such a gap puts it at its new place without a glide.
 * Use `busKey` as its key.
 */
export const GlidingBus = memo(GlidingBusMarker, sameBus);

function GlidingBusMarker({ bus, route, accessibilityLabel, size = 34, onPress }: GlidingBusProps) {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const { scale } = useMapMotion();
  const { lat, lng, distanceAlong, updatedAt } = bus.position;
  const silent = minutesSilent(updatedAt, useNow(CHECK_SILENCE_MS));
  const opacity = useSharedValue(silent > 0 ? FADED : 1);
  const distance = useSharedValue(distanceAlong);
  const lastUpdate = useRef(Date.parse(updatedAt));
  // Only where it first appears: from then on the animated props place it.
  const [start] = useState({ latitude: lat, longitude: lng });
  const low = isLowConfidence(bus);
  const press = useRef(onPress);
  useEffect(() => {
    press.current = onPress;
  });

  const track = useMemo(
    () => ({
      at: measure(route.shape),
      lat: route.shape.map((point) => point.lat),
      lng: route.shape.map((point) => point.lng),
    }),
    [route],
  );

  const { speed } = bus.position;
  const { direction } = bus;
  useEffect(() => {
    const updated = Date.parse(updatedAt);
    const resumed = updated - lastUpdate.current > GLIDES_WITHIN_MS;
    lastUpdate.current = updated;
    // Without motion the bus is only shown where it was reported.
    if (reduceMotion) return distance.set(distanceAlong);
    const age = (Date.now() - Date.parse(updatedAt)) / SECOND;
    const silentNow = minutesSilent(updatedAt, Date.now()) > 0;
    const lengthM = track.at.at(-1) ?? 0;
    const at = (seconds: number) =>
      silentNow ? distanceAlong : drivenOn({ distanceAlong, speed }, direction, seconds, lengthM);
    const ahead = (a: number, b: number) => (a - b) * (direction === 'outbound' ? 1 : -1);
    const linear = (duration: number) => ({ duration, easing: easings.glide });

    // Each glide starts from where the bus is drawn, so it is put there first.
    if (resumed) distance.set(at(age));
    const shown = resumed ? at(age) : distance.get();
    const caughtUpAt = age + durations.glide / SECOND;
    const caughtUp = at(caughtUpAt);
    const waits = ahead(caughtUp, shown) < 0 && ahead(caughtUp, shown) > -WAITS_WITHIN_M;
    const first = waits ? shown : caughtUp;
    const last = at(DRIVE_ON_S);
    const driveOn = (DRIVE_ON_S - caughtUpAt) * SECOND;
    distance.set(
      driveOn > 0 && ahead(last, first) > 0
        ? withSequence(
            withTiming(first, linear(durations.glide)),
            withTiming(last, linear(driveOn)),
          )
        : withTiming(first, linear(durations.glide)),
    );
  }, [direction, distance, distanceAlong, reduceMotion, speed, track, updatedAt]);

  useEffect(() => {
    opacity.set(withTiming(silent > 0 ? FADED : 1, timings.base));
  }, [opacity, silent]);

  // Seen from afar a bus needs seconds to cross a pixel. Moving it on every frame all the same
  // used to keep the phone too busy to scroll smoothly.
  const shown = useDerivedValue(() => {
    const step = (scale.get() / PIXELS) * PART_OF_PIXEL;
    return Math.round(distance.get() / step) * step;
  });
  const place = useDerivedValue(() => ({
    latitude: interpolate(shown.get(), track.at, track.lat, 'clamp'),
    longitude: interpolate(shown.get(), track.at, track.lng, 'clamp'),
  }));
  const animatedProps = useAnimatedProps(() => ({
    coordinate: place.get(),
    opacity: opacity.get(),
  }));
  const seen = t('bus.stale', { n: silent });
  const labelProps = useAnimatedProps(() => ({ coordinate: place.get() }));

  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setDrawn(true), DRAWN_AFTER);
    return () => clearTimeout(timer);
  }, []);

  return (
    <>
      {reduceMotion || silent > 0 ? null : (
        <BusRing start={start} place={place} size={size} color={busRingColor(low)} />
      )}
      <AnimatedMarker
        coordinate={start}
        animatedProps={animatedProps}
        anchor={CENTER}
        zIndex={3}
        // Every redraw makes a new picture of the view, too slow to do for long.
        tracksViewChanges={!drawn}
        onPress={() => press.current?.(bus)}
      >
        <View collapsable={false} style={styles.area}>
          <BusMarker
            pulse={false}
            size={size}
            lowConfidence={low}
            accessibilityLabel={accessibilityLabel}
          />
        </View>
      </AnimatedMarker>
      {silent > 0 ? (
        <AnimatedMarker
          // Android keeps the first picture, so each minute needs a new marker.
          key={seen}
          coordinate={start}
          // Where the bus is drawn, which can be a little on from where it was last seen.
          animatedProps={labelProps}
          anchor={BELOW}
          zIndex={3}
          tappable={false}
          tracksViewChanges={false}
        >
          <View collapsable={false} style={{ paddingTop: size / 2 + space[1] }}>
            <StopLabel label={seen} />
          </View>
        </AnimatedMarker>
      ) : null}
    </>
  );
}

type Place = { latitude: number; longitude: number };
type BusRingProps = { start: Place; place: SharedValue<Place>; size: number; color: string };

/** The pulse as a circle of the map itself, which costs far less than a moving picture. */
function BusRing({ start, place, size, color }: BusRingProps) {
  const { scale, pulse } = useMapMotion();
  const [red, green, blue] = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16)) as [
    number,
    number,
    number,
  ];

  const beat = useDerivedValue(() => Math.round(pulse.get() * RING_STEPS) / RING_STEPS);
  const animatedProps = useAnimatedProps(() => {
    const part = beat.get();
    const radius = (size / 2) * (1 + (PULSE_GROWTH - 1) * part) - PULSE_LINE / 2;
    const alpha = part === 0 ? 0 : Math.round(255 * PULSE_OPACITY * (1 - part));
    return {
      center: place.get(),
      radius: radius * scale.get(),
      // The number Android uses for a colour: it gets this one as it is. The types only know names.
      strokeColor: ((alpha << 24) | (red << 16) | (green << 8) | blue) as unknown as string,
    };
  });

  return (
    <AnimatedCircle
      center={start}
      radius={0}
      strokeColor="transparent"
      strokeWidth={PULSE_LINE * LINE_SCALE}
      zIndex={2}
      animatedProps={animatedProps}
    />
  );
}

const styles = StyleSheet.create({
  area: {
    width: minTouchTarget,
    height: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
