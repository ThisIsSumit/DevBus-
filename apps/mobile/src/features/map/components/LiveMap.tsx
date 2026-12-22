import type { LiveBus, Route, Stop } from '@devbus/shared';
import { memo, useImperativeHandle, useRef, type Ref } from 'react';
import { PixelRatio, Platform, StyleSheet, View } from 'react-native';
import type MapView from 'react-native-maps';
import { Marker, Polyline } from 'react-native-maps';
import { useReducedMotion } from 'react-native-reanimated';

import { STOP_LABEL_OFFSET, StopLabel, StopMarker } from '@/components/ui';
import { durations } from '@/theme/motion';
import { colors } from '@/theme/tokens';

import { BaseMap, toLatLng } from './BaseMap';
import { busKey, GlidingBus } from './GlidingBus';

/** About 40 m to a point, so a bus 7 minutes away is in view. */
const ZOOM = 11.7;
const ROAD_WIDTH = 11;
const LINE_WIDTH = 4;
/** With round caps Android draws the first number as a dot; its gaps are in screen pixels. */
const DOTS = [1, 4 * (Platform.OS === 'android' ? PixelRatio.get() : 1)];
/** Around a whole route. Wider on the right, for the label of your stop. */
const FIT_PADDING = { top: 24, right: 140, bottom: 24, left: 24 };

export type LineStyle = 'solid' | 'dotted' | 'none';

export type LiveMapHandle = {
  showStop: () => void;
  showRoute: (route: Route) => void;
};

type LiveMapProps = {
  ref: Ref<LiveMapHandle>;
  /** In the middle of the map at first, and after `showStop`. */
  stop: Stop;
  /** label is e.g. "You · Bus Stand" */
  stops: { stop: Stop; label: string; yours: boolean }[];
  routes: { route: Route; line: LineStyle }[];
  buses: { bus: LiveBus; route: Route; label: string }[];
  /** Space covered by the header and the sheet. The stop is centred in what is left. */
  padding: { top: number; bottom: number };
  onPressBus: (bus: LiveBus) => void;
  /** The map can be moved from now on. */
  onReady: () => void;
};

export function LiveMap({
  ref,
  stop,
  stops,
  routes,
  buses,
  padding,
  onPressBus,
  onReady,
}: LiveMapProps) {
  const reduceMotion = useReducedMotion();
  const map = useRef<MapView>(null);
  const camera = { center: toLatLng(stop), zoom: ZOOM, heading: 0, pitch: 0 };

  useImperativeHandle(ref, () => ({
    showStop: () =>
      map.current?.animateCamera(camera, { duration: reduceMotion ? 0 : durations.enter }),
    showRoute: (route) =>
      map.current?.fitToCoordinates(route.shape.map(toLatLng), {
        edgePadding: FIT_PADDING,
        animated: !reduceMotion,
      }),
  }));

  return (
    <BaseMap
      ref={map}
      initialCamera={camera}
      padding={padding}
      // The first camera is placed before the padding is known, so it is placed once more.
      onMapReady={() => {
        map.current?.animateCamera(camera, { duration: 0 });
        onReady();
      }}
    >
      {routes.map(({ route, line }) => (
        <RouteLines key={route.id} route={route} line={line} />
      ))}
      {stops.map((marker) => (
        // Android keeps the first picture, so a new label needs a new marker.
        <StopOnMap key={`${marker.stop.id} ${marker.label}`} {...marker} />
      ))}
      {buses.map(({ bus, route, label }) => (
        <GlidingBus
          key={busKey(bus)}
          bus={bus}
          route={route}
          accessibilityLabel={label}
          onPress={onPressBus}
        />
      ))}
    </BaseMap>
  );
}

/** Its picture is kept, so it is drawn again only when its stop or label changes. */
const StopOnMap = memo(function StopOnMap({ stop, label, yours }: LiveMapProps['stops'][number]) {
  return (
    <>
      <Marker
        coordinate={toLatLng(stop)}
        anchor={{ x: 0, y: 0.5 }}
        zIndex={1}
        tappable={false}
        tracksViewChanges={false}
      >
        <View collapsable={false} style={styles.stopLabel}>
          <StopLabel label={label} />
        </View>
      </Marker>
      <Marker
        coordinate={toLatLng(stop)}
        anchor={{ x: 0.5, y: 0.5 }}
        zIndex={2}
        tappable={false}
        tracksViewChanges={false}
      >
        <StopMarker color={yours ? 'sky' : 'pine'} />
      </Marker>
    </>
  );
});

/** The whole shape goes to the map again only when the route or its style changes. */
const RouteLines = memo(function RouteLines({ route, line }: { route: Route; line: LineStyle }) {
  const coordinates = route.shape.map(toLatLng);
  return (
    <>
      <Polyline coordinates={coordinates} strokeColor={colors.surface} strokeWidth={ROAD_WIDTH} />
      {line === 'none' ? null : (
        <Polyline
          key={line}
          coordinates={coordinates}
          strokeColor={colors.routeLine}
          strokeWidth={LINE_WIDTH}
          lineCap="round"
          lineDashPattern={line === 'dotted' ? DOTS : undefined}
          zIndex={1}
        />
      )}
    </>
  );
});

const styles = StyleSheet.create({
  stopLabel: { paddingLeft: STOP_LABEL_OFFSET },
});
