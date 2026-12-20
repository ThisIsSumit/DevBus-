import type { MapStyleElement } from 'react-native-maps';

import { colors } from '@/theme/tokens';

const hidden = [{ visibility: 'off' }];
const color = (value: string) => [{ color: value }];

/** Google Maps in the colours of 08-home-live-map.png: land, white roads, water, little else. */
export const mapStyle: MapStyleElement[] = [
  { elementType: 'geometry', stylers: color(colors.mapGround) },
  { elementType: 'labels.icon', stylers: hidden },
  { elementType: 'labels.text.fill', stylers: color(colors.muted) },
  { elementType: 'labels.text.stroke', stylers: color(colors.mapGround) },
  { featureType: 'administrative', elementType: 'geometry', stylers: hidden },
  { featureType: 'administrative.land_parcel', stylers: hidden },
  { featureType: 'administrative.neighborhood', stylers: hidden },
  { featureType: 'poi', stylers: hidden },
  { featureType: 'transit', stylers: hidden },
  { featureType: 'road', elementType: 'geometry', stylers: color(colors.surface) },
  { featureType: 'road', elementType: 'labels', stylers: hidden },
  { featureType: 'water', elementType: 'geometry', stylers: color(colors.mapWater) },
  { featureType: 'water', elementType: 'labels', stylers: hidden },
];
