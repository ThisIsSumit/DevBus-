export type SharingStatus = {
  /** Riders at the stops ahead who can see this bus because of you. */
  peopleWaiting: number;
  /** Points kept on the phone until the signal is back. */
  pointsWaiting: number;
  /** Fewer GPS readings, to save battery. */
  batterySaver: boolean;
};

/**
 * Being the bus: the mock now. Later POST /trips/join, the foreground service with its queue of
 * points, and POST /trips/{id}/leave.
 */
export interface SharingService {
  /** Starting on another bus leaves the first one. */
  start(tripId: string, dropStopId: string): void;
  setPaused(paused: boolean): void;
  /** Calls back now and after every change. Returns the function that stops it. */
  watch(listener: (status: SharingStatus) => void): () => void;
  /** Resolves once the trip counts in the rider's impact. */
  stop(): Promise<void>;
}
