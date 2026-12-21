import type { Worker } from '../worker';

/** Blends live and historical speed into arrival times for the stops ahead. */
export const etaWorker: Worker = {
  name: 'eta',
  built: false,
  start: async () => () => undefined,
};
