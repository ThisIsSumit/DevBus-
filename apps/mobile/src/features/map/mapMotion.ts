import { createContext, use } from 'react';
import type { SharedValue } from 'react-native-reanimated';

import { durations } from '../../theme/motion';

/** Metres covered by one point of the screen at zoom 0, on the equator. */
const EQUATOR_M = 156_543.034;
const DEGREE_M = 111_320;
const cosine = (degrees: number) => Math.cos((degrees * Math.PI) / 180);

export const scaleAtZoom = (zoom: number, lat: number) => (EQUATOR_M * cosine(lat)) / 2 ** zoom;

/** From the degrees the map shows across its whole width. */
export const scaleAcross = (longitudeDelta: number, lat: number, width: number) =>
  (longitudeDelta * DEGREE_M * cosine(lat)) / width;

/** Riders' phones send their points every 15 s. */
const LONGEST_GLIDE = 15_000;
const MINUTE = 60_000;

/**
 * How long a bus glides to its next place: as long as it drove, so it does not stop between two
 * updates. After a long silence it catches up quickly.
 */
export const glideFor = (droveMs: number) =>
  droveMs > MINUTE ? durations.glide : Math.min(Math.max(droveMs, durations.glide), LONGEST_GLIDE);

type MapMotion = {
  /** Metres covered by one point of the screen. */
  scale: SharedValue<number>;
  /** From 0 to 1, over and over. One for the whole map, so all rings are drawn in one go. */
  pulse: SharedValue<number>;
};

export const MapMotionContext = createContext<MapMotion | null>(null);

export function useMapMotion() {
  const motion = use(MapMotionContext);
  if (!motion) throw new Error('useMapMotion needs a BaseMap around it');
  return motion;
}
