import type { Position } from '@devbus/shared';

const EARTH_RADIUS_M = 6_371_000;
const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** Metres between two places, in a straight line. */
export function distanceBetween(a: Position, b: Position) {
  const dLat = radians(b.lat - a.lat);
  const dLng = radians(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

/** Compass direction from a to b: 0 is north, 90 is east. */
export function headingBetween(a: Position, b: Position) {
  const dLng = radians(b.lng - a.lng);
  const y = Math.sin(dLng) * Math.cos(radians(b.lat));
  const x =
    Math.cos(radians(a.lat)) * Math.sin(radians(b.lat)) -
    Math.sin(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.cos(dLng);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** Metres from the first point of the shape to each of its points. */
export function measure(shape: Position[]) {
  let total = 0;
  return shape.map((point, index) => {
    const previous = shape[index - 1];
    if (previous) total += distanceBetween(previous, point);
    return total;
  });
}

/** The place `metres` along a shape, and the direction the shape runs there. */
export function pointAlong(shape: Position[], distances: number[], metres: number) {
  const ahead = distances.findIndex((distance) => distance > metres);
  const end = ahead === -1 ? shape.length - 1 : Math.max(ahead, 1);
  const a = shape[end - 1];
  const b = shape[end];
  if (!a || !b) throw new Error('A shape needs at least two points');

  const from = distances[end - 1] ?? 0;
  const length = (distances[end] ?? 0) - from;
  const part = length === 0 ? 0 : Math.min(Math.max((metres - from) / length, 0), 1);
  return {
    lat: a.lat + (b.lat - a.lat) * part,
    lng: a.lng + (b.lng - a.lng) * part,
    heading: headingBetween(a, b),
  };
}

/** The piece of a shape between two distances, in the shape's own order. */
export function sliceAlong(shape: Position[], distances: number[], from: number, to: number) {
  const [start, end] = [from, to].map((metres) => {
    const { lat, lng } = pointAlong(shape, distances, metres);
    return { lat, lng };
  }) as [Position, Position];
  const between = shape.filter((_, index) => {
    const distance = distances[index] ?? 0;
    return distance > from && distance < to;
  });
  return [start, ...between, end];
}

/** The closest place on a shape: how far along it that is, and how far away. In metres. */
export function project(shape: Position[], distances: number[], place: Position) {
  // On a patch of road this small, the earth is flat.
  const perDegree = radians(1) * EARTH_RADIUS_M;
  const perDegreeLng = perDegree * Math.cos(radians(place.lat));
  let closest = { along: 0, off: Infinity };
  for (let end = 1; end < shape.length; end += 1) {
    const a = shape[end - 1]!;
    const b = shape[end]!;
    const ax = (a.lng - place.lng) * perDegreeLng;
    const ay = (a.lat - place.lat) * perDegree;
    const dx = (b.lng - a.lng) * perDegreeLng;
    const dy = (b.lat - a.lat) * perDegree;
    const square = dx * dx + dy * dy;
    const part = square === 0 ? 0 : Math.min(Math.max(-(ax * dx + ay * dy) / square, 0), 1);
    const off = Math.hypot(ax + dx * part, ay + dy * part);
    if (off < closest.off) {
      const from = distances[end - 1] ?? 0;
      closest = { along: from + ((distances[end] ?? from) - from) * part, off };
    }
  }
  return closest;
}
