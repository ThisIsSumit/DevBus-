import { MAX_ACCURACY_M, type Direction, type Position, type Route } from '@devbus/shared';

import { distanceBetween, measure, project } from '../../lib/geo';

/** Sharing ends this close to the drop stop (docs/architecture.md). */
export const STOP_WITHIN_M = 150;
/** Only for a bus that has been further away, so sharing can begin near the stop. */
const ARMED_BEYOND_M = 300;
/** Further from the road than this, the distance along it means nothing. */
const ON_ROAD_M = 100;

const SAVE_EVERY_M = 50;
/**
 * A bus that stands still says so with every second fix, after about 40 s: waiting phones call it
 * silent after 60 (see minutesSilent). Fixes come a little early or late.
 */
const SAVE_EVERY_MS = 35_000;

/** The same place, though the GPS wanders. */
const STILL_WITHIN_M = 100;
export const STILL_FOR_MS = 10 * 60_000;

/** One answer of the phone's GPS. */
export type Fix = Position & {
  /** Milliseconds since 1970. All rules go by this time, so a replayed trip can run faster. */
  at: number;
  /** Null when the phone cannot tell. */
  accuracy: number | null;
  speed: number | null;
  heading: number | null;
  /** Android says a mock-location app made it. The server then trusts the rider less. */
  mocked?: boolean;
};

type Spot = Position & { at: number };

/** What the rules need to know about the trip so far. */
export type Progress = {
  latest?: number;
  /** The last point that went into the queue. */
  saved?: Spot;
  /** Where the bus last was on the move. */
  moved?: Spot;
  /** Has been far enough from the drop stop for sharing to end there. */
  armed?: boolean;
  /** Metres along the route. Missing while the bus is off it. */
  along?: number;
};

export type Road = {
  shape: Position[];
  distances: number[];
  direction: Direction;
  drop: Position;
  dropAlong: number;
};

export function roadTo(dropStopId: string, route: Route, direction: Direction): Road {
  const drop = route.stops.find(({ id }) => id === dropStopId);
  if (!drop) throw new Error('The drop stop is not on this route');
  const { shape } = route;
  return { shape, distances: measure(shape), direction, drop, dropAlong: drop.distanceAlongM };
}

export type EndReason = 'drop' | 'still';

/** Takes in one fix: whether to save it as a point, and whether sharing ends here. */
export function advance(
  before: Progress,
  fix: Fix,
  road: Road,
): { progress: Progress; save: boolean; end?: EndReason } {
  // Android may hand over the same fix twice, or an old one first.
  if (before.latest !== undefined && fix.at <= before.latest) {
    return { progress: before, save: false };
  }
  const { at, lat, lng } = fix;
  const spot = { at, lat, lng };
  const accuracy = fix.accuracy ?? Infinity;
  const progress: Progress = { ...before, latest: at };

  // Vague fixes count here too, or a bus in a valley would seem to stand still.
  const { moved } = before;
  if (!moved || distanceBetween(moved, fix) > STILL_WITHIN_M + accuracy) progress.moved = spot;
  const still = at - (progress.moved?.at ?? at) >= STILL_FOR_MS;

  if (accuracy > MAX_ACCURACY_M) {
    return { progress, save: false, end: still ? 'still' : undefined };
  }

  const { saved } = before;
  const save =
    !saved || distanceBetween(saved, fix) >= SAVE_EVERY_M || at - saved.at >= SAVE_EVERY_MS;
  if (save) progress.saved = spot;

  const { along, off } = project(road.shape, road.distances, fix);
  progress.along = off <= ON_ROAD_M ? along : undefined;
  const distance = distanceBetween(road.drop, fix);
  progress.armed = before.armed || distance > ARMED_BEYOND_M;

  const atDrop =
    progress.armed && (distance <= STOP_WITHIN_M || cameBy(road, before.along, progress.along));
  return { progress, save, end: atDrop ? 'drop' : still ? 'still' : undefined };
}

/** Between two fixes a bus can drive right past the stop. */
function cameBy({ direction, dropAlong }: Road, before?: number, now?: number) {
  if (before === undefined || now === undefined) return false;
  const left = (along: number) =>
    direction === 'outbound' ? dropAlong - along : along - dropAlong;
  return left(before) > STOP_WITHIN_M && left(now) <= STOP_WITHIN_M;
}
