import type { Direction, RiderMode, Route } from '@devbus/shared';
import { getBatteryLevelAsync } from 'expo-battery';
import { getPermissionsAsync, requestPermissionsAsync } from 'expo-notifications';
import { AppState } from 'react-native';

import { i18n } from '../../i18n';
import { ApiError } from '../../lib/api';
import { haptics } from '../../lib/haptics';
import { getSession } from '../../lib/session';

import { sharingService } from './api/sharingService';
import { advance, STILL_FOR_MS, type EndReason, type Fix } from './fixes';
import { findGpsProblem, isGpsOn, startGps, stopGps, type GpsNotice, type GpsProblem } from './gps';
import { tellEnded } from './notice';
import { outbox } from './outbox';
import {
  changeShare,
  dropStop,
  getShare,
  runningShare,
  setShare,
  setStuckPoints,
  shareRoad,
} from './share';

export type SharingProblem = GpsProblem | 'signedOut' | 'notRunning' | 'failed';

export type NewShare = {
  busId: string;
  /** The trip of a bus that is live already. Everyone on it then shares the same bus. */
  tripId?: string;
  /** The line of the timetable that the bus drives. For a bus that nobody shares yet. */
  scheduledTripId: string;
  route: Route;
  direction: Direction;
  dropStopId: string;
  replay?: boolean;
  /** "conductor" for a conductor on duty. */
  mode?: RiderMode;
};

/**
 * Wants the GPS on while nothing is shared, as a conductor on duty does between trips. Its
 * notice is the notification then, and it takes the fixes.
 */
export type Watcher = {
  notice: () => GpsNotice | undefined;
  take: (fixes: Fix[]) => Promise<void>;
};

let watcher: Watcher | undefined;
export const setWatcher = (next: Watcher | undefined) => {
  watcher = next;
};

/** The app was closed for this long: the trip is over, whatever it was. */
const GONE_MS = 60 * 60_000;

/** When this run of the app last heard from the GPS. */
let lastFixAt = Date.now();
/** Whether this run of the app started the replay, which does not survive a restart. */
let replaying = false;

let starting: Promise<SharingProblem | undefined> | undefined;

/** "I'm on this bus". Answers with what went wrong, or nothing when the bus is being shared. */
export function startSharing(trip: NewShare) {
  starting ??= start(trip).finally(() => {
    starting = undefined;
  });
  return starting;
}

async function start(trip: NewShare): Promise<SharingProblem | undefined> {
  const { busId, route, direction, dropStopId, replay, mode = 'rider' } = trip;
  if (!(await getSession())) return 'signedOut';
  const problem = replay ? undefined : await findGpsProblem();
  if (problem) return problem;
  await askToShowNotification();

  const { queue, sender } = outbox();
  // Or the end of the trip before could arrive after the start of this one.
  if (queue.leaves().length > 0) await sender.flush(true);
  let tripId: string;
  try {
    tripId = await sharingService.join(
      trip.tripId ? { tripId: trip.tripId } : { scheduledTripId: trip.scheduledTripId },
      mode,
    );
  } catch (error) {
    return problemOf(error);
  }
  queue.removeLeave(tripId);

  const startedAt = Date.now();
  replaying = replay === true;
  lastFixAt = startedAt;
  setShare(
    {
      tripId,
      busId,
      routeId: route.id,
      direction,
      dropStopId,
      startedAt,
      paused: false,
      progress: {},
      replay,
      ...(mode === 'conductor' && { conductor: true }),
    },
    route,
  );
  try {
    await (replay ? stopGps() : startGps(sharingNotice()));
  } catch (error) {
    console.warn('Could not start the GPS', error);
    changeShare({ seen: true });
    await endSharing('rider');
    return 'failed';
  }
  haptics.shareStart();
  return undefined;
}

function problemOf(error: unknown): SharingProblem {
  if (!(error instanceof ApiError)) return 'failed';
  if (error.status === 401) return 'signedOut';
  return error.status === 400 || error.status === 404 ? 'notRunning' : 'failed';
}

/** Sharing works without it, but then nothing on the phone shows that it is on. */
async function askToShowNotification() {
  try {
    const { granted, canAskAgain } = await getPermissionsAsync();
    if (!granted && canAskAgain) await requestPermissionsAsync();
  } catch {
    // Not a reason to keep the bus off the map.
  }
}

export async function pauseSharing() {
  if (!runningShare()) return;
  haptics.selection();
  changeShare({ paused: true });
  await stopGps().catch(() => undefined);
}

/** Answers with what went wrong. Sharing then stays paused. */
export async function resumeSharing(): Promise<SharingProblem | undefined> {
  const share = runningShare();
  if (!share?.paused) return undefined;
  haptics.selection();
  if (!share.replay) {
    const problem = await findGpsProblem();
    if (problem) return problem;
    // The rider may have ended the trip while the phone was asking.
    if (!runningShare()) return undefined;
    try {
      await startGps(sharingNotice());
    } catch {
      return 'failed';
    }
  }
  lastFixAt = Date.now();
  // The pause was not standing still.
  changeShare({ paused: false, progress: { ...runningShare()?.progress, moved: undefined } });
  return undefined;
}

/** False when it had already ended: the button and the drop stop can come together. */
export async function endSharing(reason: EndReason | 'rider') {
  const share = runningShare();
  if (!share) return false;
  // Where the rider was is nobody's business after the trip.
  const { along } = share.progress;
  changeShare({ ended: { at: Date.now(), reason }, progress: { along } });
  if (reason !== 'rider' && AppState.currentState !== 'active') tellEnded(reason, stopName());

  const { queue } = outbox();
  queue.addLeave(share.tripId);
  await idle();
  void send(true);
  return true;
}

/** Starts the running GPS again with the settings as they are now, such as the battery saver. */
export async function refreshGps() {
  if (!(await isGpsOn().catch(() => false))) return;
  const share = runningShare();
  if (share && !share.paused && !share.replay)
    await startGps(sharingNotice()).catch(() => undefined);
  else if (!share) await idle();
}

/** With nothing shared: the GPS goes off, unless something watches between trips. */
async function idle() {
  const notice = watcher?.notice();
  if (notice) await startGps(notice).catch(() => undefined);
  else await stopGps().catch(() => undefined);
}

let handling = Promise.resolve();

/** Takes in what the GPS, or a replayed trip, says. Resolves once it is saved and sent. */
export async function takeFixes(fixes: Fix[], source: 'gps' | 'replay') {
  // One after another, as each goes on from the one before.
  handling = handling
    .then(() => handle(fixes, source))
    .catch((error: unknown) => console.warn('Lost a position', error));
  await handling;
  await send();
}

async function handle(fixes: Fix[], source: 'gps' | 'replay') {
  const battery = await batteryLevel();
  const share = runningShare();
  const fromGps = source === 'gps';
  if (!share && fromGps && watcher?.notice()) {
    await watcher.take(fixes);
    return;
  }
  if (!share || share.paused || fromGps === (share.replay === true)) {
    // Left on by mistake, as when the app was closed in the middle of ending.
    if (fromGps) await stopGps();
    return;
  }
  const road = shareRoad();
  if (!road) return;

  lastFixAt = Date.now();
  const { queue } = outbox();
  let { progress } = share;
  for (const fix of fixes) {
    const step = advance(progress, fix, road);
    progress = step.progress;
    if (step.save) {
      const { at, lat, lng, accuracy, speed, heading, mocked = false } = fix;
      queue.add(share.tripId, {
        recordedAt: new Date(at).toISOString(),
        lat,
        lng,
        // Zero would be a claim no phone can make, and the server does not accept it.
        accuracyM: Math.max(accuracy ?? 1, 1),
        speed,
        heading,
        battery,
        mocked,
      });
    }
    // A conductor's bus may wait long at a stop on the way, and the conductor stays with it.
    if (step.end && !(step.end === 'still' && share.conductor)) {
      changeShare({ progress });
      await endSharing(step.end);
      return;
    }
  }
  changeShare({ progress });
}

async function batteryLevel() {
  const level = await getBatteryLevelAsync().catch(() => -1);
  return level < 0 ? null : Math.min(level, 1);
}

async function send(force = false) {
  const { sender } = outbox();
  setStuckPoints(sender.stuck());
  await sender.flush(force);
  setStuckPoints(sender.stuck());
}

/** Every few seconds while the app is open. In the background, each fix does this instead. */
export async function checkSharing() {
  const share = runningShare();
  const quiet = Date.now() - lastFixAt > STILL_FOR_MS;
  if (share && !share.paused && !share.replay && !share.conductor && quiet) {
    await endSharing('still');
  }
  await send();
}

/** When the app opens: picks up a trip that Android, or a restart of the phone, has cut off. */
export async function continueSharing() {
  if (starting) return;
  // It had no timers while it was closed, so it cannot know how long the GPS has been quiet.
  lastFixAt = Date.now();
  const share = runningShare();
  const on = share !== undefined && !share.paused && !share.replay && (await isGpsOn());
  const quiet = Date.now() - (share?.progress.latest ?? share?.startedAt ?? 0);
  if (share && (share.replay ? !replaying : !on && quiet > GONE_MS)) {
    changeShare({ seen: true });
    await endSharing('rider');
  } else if (share && !share.paused && !share.replay && !on) {
    // Without permission any more it stays paused, and "Resume" asks for it again.
    await startGps(sharingNotice()).catch(() => changeShare({ paused: true }));
  }
  if (!runningShare()) await idle();
  if (getShare()) await send(true);
}

function stopName() {
  const stop = dropStop();
  return (i18n.language === 'hi' ? stop?.nameHi : stop?.nameEn) ?? '';
}

const sharingNotice = (): GpsNotice => ({
  title: i18n.t('share.notification'),
  body: i18n.t('share.notificationDetail', { stop: stopName() }),
});
