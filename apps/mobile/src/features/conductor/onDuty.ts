import { dateOf, dutyTrip, route as routeSchema, type Position, type Route } from '@devbus/shared';
import { z } from 'zod';

import { i18n } from '../../i18n';
import { hasConsent } from '../../lib/consent';
import { storage } from '../../lib/mmkv';
import { findGpsProblem, startGps, stopGps, type GpsNotice, type GpsProblem } from '../sharing/gps';
import { runningShare } from '../sharing/share';
import { endSharing, setWatcher, startSharing } from '../sharing/sharing';

import { conductorService } from './api';
import { DUTY_KEY, lastStopOf, parseDuty, tripToJoin, type Duty } from './duty';

/*
 * A conductor on duty shares every trip of their bus by themselves. Between trips the GPS stays on,
 * with nothing shared, and each fix asks whether a departure of their route is due here. That trip
 * is shared to its last stop, where the bus waits for the next one.
 */

const PLAN_KEY = 'dutyPlan';
const ROUTE_KEY = 'dutyRoute';
/** Today's departures are asked again after this, for buses that others started or ended. */
const FRESH_MS = 5 * 60_000;
/** A vaguer fix could put the phone at the wrong end of the bus stand. */
const PRECISE_M = 200;

const plan = z.object({
  date: z.string(),
  routeId: z.string(),
  trips: z.array(dutyTrip),
  fetchedAt: z.number(),
  /** Departures this phone has shared today, so it never starts one twice. */
  joined: z.array(z.string()),
});
type Plan = z.infer<typeof plan>;

const readSaved = <Schema extends z.ZodType>(key: string, schema: Schema) => {
  try {
    return schema.safeParse(JSON.parse(storage.getString(key) ?? 'null')).data as
      z.infer<Schema> | undefined;
  } catch {
    return undefined;
  }
};
const readDuty = () => parseDuty(storage.getString(DUTY_KEY));
const saveDuty = (duty: Duty) => storage.set(DUTY_KEY, JSON.stringify(duty));
const savePlan = (next: Plan) => storage.set(PLAN_KEY, JSON.stringify(next));

const waitingNotice = (): GpsNotice => ({
  title: i18n.t('conductor.notice'),
  body: i18n.t('conductor.noticeDetail'),
});

setWatcher({
  notice: () => (readDuty()?.onDuty ? waitingNotice() : undefined),
  async take(fixes) {
    const fix = fixes.at(-1);
    if (fix && (fix.accuracy ?? 0) <= PRECISE_M) await checkDuty(fix, Date.now());
  },
});

export type DutyProblem = GpsProblem | 'noConsent' | 'failed';

/**
 * Switches duty on. The GPS starts at once, and the first departure due at the stop where the phone
 * is gets shared. Answers with what keeps it off.
 */
export async function goOnDuty(route: Route): Promise<DutyProblem | undefined> {
  // The switch moves at once; a problem moves it back.
  saveDuty({ routeId: route.id, onDuty: true });
  storage.set(ROUTE_KEY, JSON.stringify(route));
  const problem = hasConsent()
    ? await findGpsProblem().catch(() => 'failed' as const)
    : 'noConsent';
  if (!problem && !runningShare()) {
    try {
      await startGps(waitingNotice());
    } catch {
      saveDuty({ routeId: route.id, onDuty: false });
      return 'failed';
    }
  }
  if (problem) saveDuty({ routeId: route.id, onDuty: false });
  return problem;
}

/** The route of a conductor on duty now. */
export const onDutyRoute = () => {
  const duty = readDuty();
  return duty?.onDuty ? duty.routeId : undefined;
};

/** Ends the trip a conductor is sharing, and turns the GPS off. */
export async function goOffDuty(routeId: string) {
  saveDuty({ routeId, onDuty: false });
  const share = runningShare();
  if (share?.conductor) await endSharing('rider');
  else if (!share) await stopGps().catch(() => undefined);
}

/** Starts sharing the departure due here, if there is one. */
export async function checkDuty(here: Position, now: number) {
  const duty = readDuty();
  if (!duty?.onDuty || runningShare()) return;
  const route = readSaved(ROUTE_KEY, routeSchema);
  const today = route?.id === duty.routeId ? await planFor(duty.routeId, now) : undefined;
  if (!route || !today) return;
  const trip = tripToJoin(today.trips, route, today.joined, now, here);
  const last = trip && lastStopOf(route, trip.direction);
  if (!trip || !last) return;

  savePlan({ ...today, joined: [...today.joined, trip.scheduledTripId] });
  const problem = await startSharing({
    busId: trip.scheduledTripId,
    scheduledTripId: trip.scheduledTripId,
    route,
    direction: trip.direction,
    dropStopId: last.id,
    mode: 'conductor',
  });
  if (!problem) return;
  console.warn('Could not share the departure', problem);
  // Without a network the next fix tries again. A bus that cannot be shared is left alone.
  if (problem === 'failed') savePlan(today);
}

/** Today's departures, from the server when it answers, else as known before. */
async function planFor(routeId: string, now: number): Promise<Plan | undefined> {
  const saved = readSaved(PLAN_KEY, plan);
  const same = saved?.date === dateOf(now) && saved.routeId === routeId ? saved : undefined;
  if (same && now - same.fetchedAt < FRESH_MS) return same;
  try {
    const { trips } = await conductorService.getToday(routeId);
    const next = { date: dateOf(now), routeId, trips, fetchedAt: now, joined: same?.joined ?? [] };
    savePlan(next);
    return next;
  } catch {
    return same;
  }
}
