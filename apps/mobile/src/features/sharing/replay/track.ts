import type { Direction, Route } from '@devbus/shared';

import { distanceBetween, headingBetween, measure, project } from '../../../lib/geo';
import { STILL_FOR_MS, type Fix } from '../fixes';

import type { TrackPoint } from './gpx';

/** As often as the real GPS is asked, in the time of the trip. */
export const FIX_EVERY_MS = 20_000;
const GOOD_ACCURACY_M = 8;

/**
 * What the GPS would have said on this trip, once every 20 s. Afterwards the bus stands at the end,
 * until sharing stops by itself. With `speed` 60 a minute takes a second: the times then begin in
 * the past, so that the last fix is from when it is played.
 */
export function fixesOf(track: TrackPoint[], speed: number, now: number): Fix[] {
  const first = track[0];
  const last = track.at(-1);
  if (!first || !last) return [];
  const lasts = last.at - first.at + STILL_FOR_MS + FIX_EVERY_MS;
  const startsAt = now + lasts / speed - lasts;

  const fixes: Fix[] = [];
  let next = 1;
  for (let elapsed = 0; elapsed <= lasts; elapsed += FIX_EVERY_MS) {
    const time = first.at + elapsed;
    while (next < track.length - 1 && track[next]!.at < time) next += 1;
    const a = track[next - 1]!;
    const b = track[next]!;
    const part = Math.min((time - a.at) / (b.at - a.at), 1);
    const standing = time > last.at;
    fixes.push({
      at: Math.round(startsAt + elapsed),
      lat: a.lat + (b.lat - a.lat) * part,
      lng: a.lng + (b.lng - a.lng) * part,
      accuracy: GOOD_ACCURACY_M,
      speed: standing ? 0 : (distanceBetween(a, b) / (b.at - a.at)) * 1000,
      heading: standing ? null : headingBetween(a, b),
    });
  }
  return fixes;
}

export type Match = {
  route: Route;
  direction: Direction;
  /** Metres between the track and the road, on average. */
  off: number;
};

const SAMPLES = 20;

/** The route that a track follows best, and which way. */
export function matchRoute(track: TrackPoint[], routes: Route[]): Match | undefined {
  const step = Math.max(1, Math.floor(track.length / SAMPLES));
  const samples = track.filter((_, index) => index % step === 0);
  const matches = routes.map((route): Match => {
    const distances = measure(route.shape);
    const places = samples.map((point) => project(route.shape, distances, point));
    const off = places.reduce((sum, place) => sum + place.off, 0) / places.length;
    const forward = (places.at(-1)?.along ?? 0) >= (places[0]?.along ?? 0);
    return { route, direction: forward ? 'outbound' : 'inbound', off };
  });
  return matches.sort((a, b) => a.off - b.off)[0];
}
