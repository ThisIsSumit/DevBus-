import type { Worker } from '../worker';

/** Deletes raw location points after 30 days. */
export const cleanupWorker: Worker = {
  name: 'cleanup',
  built: false,
  start: async () => undefined,
};
