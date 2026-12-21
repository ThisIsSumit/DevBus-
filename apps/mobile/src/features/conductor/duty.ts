import {
  startOfDay,
  timetableAt,
  type Direction,
  type DutyTrip,
  type Position,
  type Route,
} from '@devbus/shared';
import { z } from 'zod';

import { distanceBetween } from '../../lib/geo';

export const DUTY_KEY = 'duty';

/** Kept on the phone once the PIN has been accepted. The PIN itself is never saved. */
const duty = z.object({ routeId: z.string().min(1), onDuty: z.boolean() });
export type Duty = z.infer<typeof duty>;

/** Reads what was saved. Anything unexpected counts as not verified. */
export function parseDuty(saved: string | undefined): Duty | undefined {
  try {
    return duty.safeParse(JSON.parse(saved ?? 'null')).data;
  } catch {
    return undefined;
  }
}

const MINUTE = 60_000;
/** A bus may leave a little early, and quite a bit late. */
const JOIN_FROM_MS = -2 * MINUTE;
const JOIN_UNTIL_MS = 20 * MINUTE;
/** About the size of a bus stand. */
const AT_STOP_M = 500;

export const firstStopOf = (route: Route, direction: Direction) =>
  route.stops.at(direction === 'outbound' ? 0 : -1);
export const lastStopOf = (route: Route, direction: Direction) =>
  route.stops.at(direction === 'outbound' ? -1 : 0);

/**
 * The departure a conductor on duty is on now: due to leave, from the stop where the phone is.
 * Departures already shared today (`joined`) and those that are over are left out.
 */
export function tripToJoin(
  trips: DutyTrip[],
  route: Route,
  joined: string[],
  now: number,
  here: Position,
): DutyTrip | undefined {
  const day = startOfDay(now);
  return trips.find(({ scheduledTripId, direction, departTime, status }) => {
    if (status === 'done' || joined.includes(scheduledTripId)) return false;
    const late = now - timetableAt(day, departTime, 0);
    const first = firstStopOf(route, direction);
    return (
      late >= JOIN_FROM_MS &&
      late <= JOIN_UNTIL_MS &&
      first !== undefined &&
      distanceBetween(first, here) <= AT_STOP_M
    );
  });
}
