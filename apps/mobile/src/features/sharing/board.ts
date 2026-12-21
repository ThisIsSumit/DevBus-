import type { Arrival } from '../tracking/arrivals';

/** Further off, the rider cannot be on that bus yet. */
const BOARDING_MS = 60 * 60_000;

/** Whether a rider may be on this bus of the timetable, and so be the first to share it. */
export const canBoard = (arrival: Arrival, now: number) =>
  arrival.scheduledTripId !== undefined && arrival.time - now <= BOARDING_MS;
