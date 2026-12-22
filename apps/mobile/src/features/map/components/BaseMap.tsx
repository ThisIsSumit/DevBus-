import type { Position } from '@devbus/shared';
import Constants from 'expo-constants';
import { useIsFocused } from 'expo-router';
import { useEffect, useMemo, type ReactNode, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import MapView, { PROVIDER_GOOGLE, type Camera, type MapViewProps } from 'react-native-maps';
import {
  cancelAnimation,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { Text } from '@/components/ui/Text';
import { typeFor } from '@/theme/hindi';
import { timings } from '@/theme/motion';
import { colors, type } from '@/theme/tokens';

import { MapMotionContext, scaleAcross, scaleAtZoom } from '../mapMotion';
import { mapStyle } from '../mapStyle';

export const toLatLng = ({ lat, lng }: Position) => ({ latitude: lat, longitude: lng });

type BaseMapProps = Pick<MapViewProps, 'onMapReady' | 'scrollEnabled' | 'zoomEnabled'> & {
  ref?: Ref<MapView>;
  initialCamera: Camera & { zoom: number };
  /** Space covered by whatever lies over the map. */
  padding: { top: number; bottom: number };
  children: ReactNode;
};

/** Google Maps in DevBus colours, always flat and facing north. */
export function BaseMap({ padding, initialCamera, children, ...props }: BaseMapProps) {
  const { t } = useTranslation();
  // The map is as wide as the screen.
  const { width } = useWindowDimensions();
  const focused = useIsFocused();
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(scaleAtZoom(initialCamera.zoom, initialCamera.center.latitude));
  const pulse = useSharedValue(0);
  const motion = useMemo(() => ({ scale, pulse }), [pulse, scale]);

  useEffect(() => {
    if (!focused || reduceMotion) return;
    pulse.set(0);
    pulse.set(withRepeat(withTiming(1, timings.pulse), -1));
    return () => cancelAnimation(pulse);
  }, [focused, pulse, reduceMotion]);

  // Google Maps closes the whole app when it starts without a key.
  if (!Constants.expoConfig?.extra?.hasMapsKey) {
    return (
      <View style={[styles.noKey, { paddingTop: padding.top, paddingBottom: padding.bottom }]}>
        <Text style={[typeFor(type.stop, t('home.noMapKey')), styles.noKeyText]}>
          {t('home.noMapKey')}
        </Text>
      </View>
    );
  }

  return (
    <MapView
      provider={PROVIDER_GOOGLE}
      style={StyleSheet.absoluteFill}
      customMapStyle={mapStyle}
      mapPadding={{ top: padding.top, right: 0, bottom: padding.bottom, left: 0 }}
      moveOnMarkerPress={false}
      pitchEnabled={false}
      rotateEnabled={false}
      showsCompass={false}
      toolbarEnabled={false}
      initialCamera={initialCamera}
      onRegionChangeComplete={({ latitude, longitudeDelta }) =>
        scale.set(scaleAcross(longitudeDelta, latitude, width))
      }
      {...props}
    >
      <MapMotionContext value={motion}>{children}</MapMotionContext>
    </MapView>
  );
}

const styles = StyleSheet.create({
  noKey: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
    backgroundColor: colors.mapGround,
  },
  noKeyText: { color: colors.soft, textAlign: 'center' },
});
