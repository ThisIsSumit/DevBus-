import type { SharingService, SharingStatus } from '../src/features/share/api/sharingService';

import { appTransit } from './appTransit';
import { liveBuses } from './liveBuses';
import { addTrip } from './mockImpactService';

const POINT_EVERY_MS = 20_000;
/** A weak stretch until this many points wait, then they are sent and the signal holds. */
const WEAK_POINTS = 12;
const CYCLE_POINTS = 18;

let sharing: { tripId: string; paused: boolean; points: number } | undefined;
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<(status: SharingStatus) => void>();

/** The numbers of 16-sharing-live.png to begin with. */
const status = (): SharingStatus => {
  const waiting = (sharing?.points ?? 0) % CYCLE_POINTS;
  return {
    peopleWaiting: 14,
    pointsWaiting: waiting < WEAK_POINTS ? waiting : 0,
    batterySaver: true,
  };
};
const tell = () => listeners.forEach((listener) => listener(status()));

export const mockSharingService: SharingService = {
  start(tripId) {
    sharing = { tripId, paused: false, points: 6 };
    clearInterval(timer);
    timer = setInterval(() => {
      if (!sharing || sharing.paused) return;
      sharing.points += 1;
      tell();
    }, POINT_EVERY_MS);
    tell();
  },

  setPaused(paused) {
    if (sharing) sharing.paused = paused;
  },

  watch(listener) {
    listeners.add(listener);
    listener(status());
    return () => listeners.delete(listener);
  },

  async stop() {
    clearInterval(timer);
    const bus = liveBuses.find(({ id }) => sharing?.tripId.startsWith(`${id}-`));
    sharing = undefined;
    const routes = await appTransit.getRoutes();
    const route = routes.find(({ code }) => code === bus?.routeCode);
    if (bus && route) {
      addTrip({
        routeId: route.id,
        direction: bus.direction,
        peopleHelped: status().peopleWaiting,
      });
    }
  },
};
