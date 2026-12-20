import type { Worker } from '../worker';

/** Reads the `points` stream, snaps points to the route, drops outliers and merges riders. */
export const locationWorker: Worker = {
  name: 'location',
  built: false,
  start: async () => undefined,
};
