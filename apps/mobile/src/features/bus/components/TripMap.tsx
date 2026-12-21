import type { LiveBus, Route } from '@devbus/shared';
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import type MapView from 'react-native-maps';
import { Marker, Polyline } from 'react-native-maps';
import { useReducedMotion } from 'react-native-reanimated';

import { StopMarker } from '@/components/ui';
import { BaseMap, toLatLng } from '@/features/map/components/BaseMap';
import { busKey, GlidingBus } from '@/features/map/components/GlidingBus';
import { drivenOn } from '@/features/map/mapMotion';
import { minutesSilent } from '@/features/tracking/silence';
import { useNow } from '@/hooks/useNow';
import { measure, sliceAlong } from '@/lib/geo';
import { colors, radii } from '@/theme/tokens';

import type { StopOnTrip } from '../trip';

const ROAD_WIDTH = 12;
const LINE_WIDTH = 4;
const BUS_SIZE = 36;
const YOUR_STOP_SIZE = 24;
const CENTER = { x: 0.5, y: 0.5 };
/** The lines follow the bus as it drives on between updates. */
const LINES_EVERY_MS = 2000;
/** At least this much road on either side of the bus, in metres. */
const MIN_VIEW_M = 800;
/** The map zooms in each time the way left shrinks by this much. Until then the bus moves over it. */
const ZOOM_STEP = 1.3;
/** Keeps the bus and the stop clear of the edges and of the buttons at the top. */
const FIT_PADDING = { top: 14, right: 34, bottom: 22, left: 12 };

type TripMapProps = {
  bus: LiveBus;
  route: Route;
  stops: StopOnTrip[];
  /** The stop the countdown runs to. */
  destination: StopOnTrip;
  yourStopId: string;
  padding: { top: number; bottom: number };
};

/** Follows the bus by itself: the road behind it and the stop ahead stay in view. */
export function TripMap({ bus, route, stops, destination, yourStopId, padding }: TripMapProps) {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const map = useRef<MapView>(null);
  const placed = useRef(false);
  const [ready, setReady] = useState(false);
  const { distanceAlong } = bus.position;

  const distances = useMemo(() => measure(route.shape), [route]);
  const length = distances.at(-1) ?? 0;
  const piece = (from: number, to: number) =>
    sliceAlong(route.shape, distances, Math.max(from, 0), Math.min(to, length)).map(toLatLng);

  // The bus covers the place where the two lines meet, so that place need not glide with it.
  const now = useNow(LINES_EVERY_MS);
  const { updatedAt } = bus.position;
  const drives = !reduceMotion && minutesSilent(updatedAt, now) === 0;
  const age = (now - Date.parse(updatedAt)) / 1000;
  const meet = drives ? drivenOn(bus.position, bus.direction, age, length) : distanceAlong;
  const before = piece(0, meet);
  const after = piece(meet, length);
  const [passed, ahead] = bus.direction === 'outbound' ? [before, after] : [after, before];

  const toGo = Math.max(Math.abs(destination.stop.distanceAlongM - distanceAlong), MIN_VIEW_M);
  const zoomStep = Math.ceil(Math.log(toGo) / Math.log(ZOOM_STEP));

  const follow = useEffectEvent(() => {
    map.current?.fitToCoordinates(piece(distanceAlong - toGo, distanceAlong + toGo), {
      edgePadding: FIT_PADDING,
      animated: placed.current && !reduceMotion,
    });
    placed.current = true;
  });
  useEffect(() => {
    if (ready) follow();
  }, [destination.stop.id, ready, zoomStep]);

  return (
    <BaseMap
      ref={map}
      initialCamera={{ center: toLatLng(bus.position), zoom: 12, heading: 0, pitch: 0 }}
      padding={padding}
      scrollEnabled={false}
      zoomEnabled={false}
      onMapReady={() => setReady(true)}
    >
      <Polyline
        coordinates={route.shape.map(toLatLng)}
        strokeColor={colors.surface}
        strokeWidth={ROAD_WIDTH}
      />
      <Polyline
        coordinates={passed}
        strokeColor={colors.routePassed}
        strokeWidth={LINE_WIDTH}
        zIndex={1}
      />
      <Polyline coordinates={ahead} strokeColor={colors.pine} strokeWidth={LINE_WIDTH} zIndex={1} />
      {stops.map(({ stop, passed: gone }) => {
        const yours = stop.id === yourStopId;
        return (
          <Marker
            // Android keeps the first picture, so a new colour needs a new marker.
            key={`${stop.id} ${gone}`}
            coordinate={toLatLng(stop)}
            anchor={CENTER}
            zIndex={yours ? 2 : 1}
            tappable={false}
            tracksViewChanges={false}
          >
            {yours ? (
              <StopMarker size={YOUR_STOP_SIZE} />
            ) : (
              <View collapsable={false} style={[styles.stop, gone && styles.stopPassed]} />
            )}
          </Marker>
        );
      })}
      <GlidingBus
        key={busKey(bus)}
        bus={bus}
        route={route}
        size={BUS_SIZE}
        accessibilityLabel={t('bus.here')}
      />
    </BaseMap>
  );
}

const styles = StyleSheet.create({
  stop: {
    width: 15,
    height: 15,
    borderWidth: 3,
    borderColor: colors.pine,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
  },
  stopPassed: { borderColor: colors.routePassed },
});
