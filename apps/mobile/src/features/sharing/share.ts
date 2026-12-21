import type { Direction, Route } from '@devbus/shared';
import { create } from 'zustand';

import { storage } from '../../lib/mmkv';

import { roadTo, type EndReason, type Progress, type Road } from './fixes';

export type Share = {
  /** The trip on the server, where the points go. */
  tripId: string;
  /** The live bus it was started from, as in the address of its screens. */
  busId: string;
  routeId: string;
  direction: Direction;
  /** Sharing stops by itself here. */
  dropStopId: string;
  /** Milliseconds since 1970. */
  startedAt: number;
  paused: boolean;
  progress: Progress;
  /** The share stays after its end, so the screen does not change while it slides away. */
  ended?: { at: number; reason: EndReason | 'rider' };
  /** The rider has been shown that it ended. */
  seen?: boolean;
  /** A recorded trip, in development builds. The GPS stays off. */
  replay?: boolean;
  /** Shared by a conductor on duty: it goes on to the last stop, also through long waits. */
  conductor?: boolean;
};

const SHARE_KEY = 'share';
const ROUTE_KEY = 'shareRoute';

/** Kept on the phone: Android may close the app during a trip, and starts it again without a screen. */
const read = <Saved>(key: string) => {
  const saved = storage.getString(key);
  return saved ? (JSON.parse(saved) as Saved) : undefined;
};

type State = {
  share?: Share;
  /** The road of that trip. */
  route?: Route;
  /** Points that could not be sent so far. */
  stuck: number;
};

const useStore = create<State>(() => ({
  share: read<Share>(SHARE_KEY),
  route: read<Route>(ROUTE_KEY),
  stuck: 0,
}));

/** The trip being shared now, or the last one. It goes on while other screens are open. */
export const useShare = () => useStore(({ share }) => share);
export const useShareRoute = () => useStore(({ route }) => route);
export const useStuckPoints = () => useStore(({ stuck }) => stuck);
export const setStuckPoints = (stuck: number) => useStore.setState({ stuck });

export const getShare = () => useStore.getState().share;

/** The share, while it has not ended. Paused counts as running. */
export function runningShare() {
  const share = getShare();
  return share && !share.ended ? share : undefined;
}

export function setShare(share: Share, route: Route) {
  road = undefined;
  storage.set(ROUTE_KEY, JSON.stringify(route));
  storage.set(SHARE_KEY, JSON.stringify(share));
  useStore.setState({ share, route });
}

export function changeShare(part: Partial<Share>) {
  const share = getShare();
  if (!share) return;
  const next = { ...share, ...part };
  storage.set(SHARE_KEY, JSON.stringify(next));
  useStore.setState({ share: next });
}

export function dropStop() {
  const { share, route } = useStore.getState();
  return route?.stops.find(({ id }) => id === share?.dropStopId);
}

let road: Road | undefined;

/** The way to the drop stop. Worked out once, as it measures the whole road. */
export function shareRoad() {
  const { share, route } = useStore.getState();
  if (!road && share && route) road = roadTo(share.dropStopId, route, share.direction);
  return road;
}
