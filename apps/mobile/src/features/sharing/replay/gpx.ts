import type { Position } from '@devbus/shared';

import { distanceBetween } from '../../../lib/geo';

/** `at` is in milliseconds since 1970, or since the start of a track without times. */
export type TrackPoint = Position & { at: number };

/** A hill bus, for tracks that do not say when. */
const USUAL_SPEED = 35 / 3.6;

const POINT = /<(?:\w+:)?(trkpt|rtept)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?\1>)/g;
const TIME = /<(?:\w+:)?time>\s*([^<]+?)\s*<\//;

/** Reads the points of a GPX file, in the order they were recorded. */
export function readGpx(text: string): TrackPoint[] {
  const points = [...text.matchAll(POINT)].flatMap(([, , attributes = '', inside = '']) => {
    const lat = attribute(attributes, 'lat');
    const lng = attribute(attributes, 'lon');
    const at = Date.parse(TIME.exec(inside)?.[1] ?? '');
    return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? [{ lat, lng, at }] : [];
  });
  if (points.length < 2) throw new Error('This GPX file has no track');
  if (points.every(({ at }) => Number.isNaN(at))) return atUsualSpeed(points);

  const timed: TrackPoint[] = [];
  for (const point of points) {
    // Also drops points without a time of their own, and steps back in time.
    if (point.at > (timed.at(-1)?.at ?? -Infinity)) timed.push(point);
  }
  if (timed.length < 2) throw new Error('This GPX file has no usable times');
  return timed;
}

export function atUsualSpeed(shape: Position[]): TrackPoint[] {
  let at = 0;
  return shape.map(({ lat, lng }, index) => {
    const previous = shape[index - 1];
    if (previous) at += (distanceBetween(previous, { lat, lng }) / USUAL_SPEED) * 1000;
    return { lat, lng, at };
  });
}

function attribute(attributes: string, name: string) {
  const value = new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`).exec(attributes)?.[1];
  return value === undefined ? NaN : Number(value);
}
