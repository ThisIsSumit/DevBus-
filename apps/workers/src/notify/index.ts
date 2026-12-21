import type { Worker } from '../worker';

/** Sends Expo push notifications for stop alerts. */
export const notifyWorker: Worker = {
  name: 'notify',
  built: false,
  start: async () => () => undefined,
};
