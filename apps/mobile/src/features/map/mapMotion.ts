import { createContext, use } from 'react';
import type { BusPosition, Direction } from '@devbus/shared';
import type { SharedValue } from 'react-native-reanimated';

/** Metres covered by one point of the screen at zoom 0, on the equator. */
const EQUATOR_M = 156_543.034;
const DEGREE_M = 111_320;
const cosine = (degrees: number) => Math.cos((degrees * Math.PI) / 180);

export const scaleAtZoom = (zoom: number, lat: number) => (EQUATOR_M * cosine(lat)) / 2 ** zoom;

/** From the degrees the map shows across its whole width. */
export const scaleAcross = (longitudeDelta: number, lat: number, width: number) =>
  (longitudeDelta * DEGREE_M * cosine(lat)) / width;

/** A phone takes a fix every 20 s, which reaches the others a few seconds later. */
export const DRIVE_ON_S = 25;

/**
 * Where a bus is `seconds` after its last update, if it drove on at its own speed: so it moves on
 * between two fixes instead of standing still. Never more than DRIVE_ON_S, nor off the route.
 */
export function drivenOn(
  { distanceAlong, speed }: Pick<BusPosition, 'distanceAlong' | 'speed'>,
  direction: Direction,
  seconds: number,
  lengthM: number,
) {
  const sign = direction === 'outbound' ? 1 : -1;
  const driven = speed * Math.min(Math.max(seconds, 0), DRIVE_ON_S);
  return Math.min(Math.max(distanceAlong + sign * driven, 0), lengthM);
}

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
