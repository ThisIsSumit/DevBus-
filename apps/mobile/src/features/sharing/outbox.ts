import { openDatabaseSync } from 'expo-sqlite';

import { sharingService } from './api/sharingService';
import { createQueue } from './queue';
import { createSender } from './sender';

let offline = false;
/** Only for trying out a trip without signal, on the replay page of development builds. */
export const setOffline = (next: boolean) => {
  offline = next;
};
export const isOffline = () => offline;

const unlessOffline = <Args extends unknown[]>(send: (...args: Args) => Promise<void>) => {
  return async (...args: Args) => {
    // What fetch throws in airplane mode.
    if (offline) throw new TypeError('No network, as set on the replay page');
    await send(...args);
  };
};

function open() {
  const queue = createQueue(openDatabaseSync('sharing.db'));
  const sender = createSender(queue, {
    sendPoints: unlessOffline(sharingService.sendPoints),
    leave: unlessOffline(sharingService.leave),
  });
  return { queue, sender };
}

let opened: ReturnType<typeof open> | undefined;
/** The queue and what empties it. Opened on first use, so an app that never shares has no file. */
export const outbox = () => (opened ??= open());

/** Drops the points still waiting, when the account is deleted. */
export const forgetWaitingPoints = () => outbox().queue.clear();
