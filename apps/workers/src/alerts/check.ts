import { schema } from '@devbus/db';
import {
  alertFiredKey,
  alertLateKey,
  confidenceOf,
  dateOf,
  indiaTime,
  LATE_ALERT_S,
  runOf,
  startOfDay,
  timetableAt,
  usualDelayS,
  weekday,
  type BusEtaUpdate,
  type PushData,
} from '@devbus/shared';
import { inArray, sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';

import type { Context } from '../worker';

import type { Push, Sender } from './push';
import { textsIn } from './texts';

const { devices, stopAlerts } = schema;

export type AlertsContext = Context & { send: Sender };

const MINUTE = 60_000;
/** Each run of a bus is told once. The keys outlive the longest run. */
const REMEMBER_S = 36 * 60 * 60;
/** A weekly alert the worker missed by a few minutes still goes, one long past does not. */
const CATCH_UP_MS = 5 * MINUTE;

/** Something to tell a rider, on each of their phones, in its language. */
export type Tell = {
  userId: string;
  data: PushData;
  channelId: Push['channelId'];
  text: (lang: string) => Pick<Push, 'title' | 'body'>;
};

type Names = { routeEn: string; routeHi: string; stopEn: string; stopHi: string };

/** "08:42", India time. */
const clockOf = (time: number) => indiaTime(time).toISOString().slice(11, 16);

const placeOf = (names: Names, lang: string, time: number) => ({
  bus: lang === 'hi' ? names.routeHi : names.routeEn,
  stop: lang === 'hi' ? names.stopHi : names.stopEn,
  clock: clockOf(time),
});

const isSnoozed = (snoozedUntil: number | null, now: number) =>
  snoozedUntil !== null && snoozedUntil > now;

/** True the first time only: across runs of the worker, and between several of them. */
const claim = async (redis: Redis, key: string) =>
  (await redis.set(key, '1', 'EX', REMEMBER_S, 'NX')) === 'OK';

/**
 * With each new ETA of a bus: alerts for it, and those that repeat for its departure on this day,
 * go off once when the bus is close enough, and once if it runs late.
 */
export async function checkBus(context: AlertsContext, bus: BusEtaUpdate, now: number) {
  const rows = await context.db.execute<
    Names & {
      id: string;
      userId: string;
      tripId: string | null;
      stopId: string;
      minutesBefore: number;
      tellIfLate: boolean;
      snoozedUntil: number | null;
      scheduledTripId: string;
      serviceDate: string;
    }
  >(sql`
    select
      a.id,
      a.user_id as "userId",
      a.trip_id as "tripId",
      a.stop_id as "stopId",
      a.minutes_before as "minutesBefore",
      a.tell_if_late as "tellIfLate",
      extract(epoch from a.snoozed_until)::float8 * 1000 as "snoozedUntil",
      t.scheduled_trip_id as "scheduledTripId",
      t.service_date::text as "serviceDate",
      r.name_en as "routeEn",
      r.name_hi as "routeHi",
      s.name_en as "stopEn",
      s.name_hi as "stopHi"
    from trips t
    join scheduled_trips st on st.id = t.scheduled_trip_id
    join routes r on r.id = st.route_id
    join stop_alerts a on a.enabled and (
      a.trip_id = t.id
      or (
        a.scheduled_trip_id = t.scheduled_trip_id
        and extract(isodow from t.service_date)::smallint = any(a.days_of_week)
      )
    )
    join stops s on s.id = a.stop_id
    where t.id = ${bus.tripId}`);

  const high = confidenceOf(bus) === 'high';
  const late = bus.delayS !== null && bus.delayS >= LATE_ALERT_S;
  const tells: Tell[] = [];
  const fired: string[] = [];
  for (const alert of rows) {
    const eta = bus.etas[alert.stopId];
    // The bus has gone by the stop.
    if (!eta) continue;
    const time = Date.parse(eta);
    const run = runOf(alert.scheduledTripId, alert.serviceDate);
    const { id: alertId, userId, stopId } = alert;

    const due = time - now <= alert.minutesBefore * MINUTE;
    if (
      due &&
      !isSnoozed(alert.snoozedUntil, now) &&
      (await claim(context.redis, alertFiredKey(alertId, run)))
    ) {
      if (alert.tripId) fired.push(alertId);
      const n = Math.max(1, Math.ceil((time - now) / MINUTE));
      tells.push({
        userId,
        channelId: 'arrivals',
        data: {
          kind: 'trip',
          alertId,
          repeating: alert.tripId === null,
          tripId: bus.tripId,
          routeId: bus.routeId,
          stopId,
          minutesBefore: alert.minutesBefore,
          tellIfLate: alert.tellIfLate,
          time: new Date(time).toISOString(),
        },
        text: (lang) => ({
          title: textsIn(lang).trip(n),
          body: textsIn(lang).tripDetail(placeOf(alert, lang, time), high),
        }),
      });
    }

    if (alert.tellIfLate && late && (await claim(context.redis, alertLateKey(alertId, run)))) {
      const n = Math.round((bus.delayS ?? 0) / 60);
      tells.push({
        userId,
        channelId: 'late',
        data: { kind: 'late', alertId, tripId: bus.tripId, stopId },
        text: (lang) => ({
          title: textsIn(lang).late,
          body: textsIn(lang).lateDetail(placeOf(alert, lang, time), n),
        }),
      });
    }
  }

  if (fired.length > 0) {
    await context.db
      .update(stopAlerts)
      .set({ firedAt: new Date(now) })
      .where(inArray(stopAlerts.id, fired));
  }
  await deliver(context, tells);
}

/**
 * Once a minute: repeating alerts whose bus nobody shares go off by the timetable, with the
 * departure's usual delay. A bus that is live is left to checkBus, which knows better.
 */
export async function checkTimetable(context: AlertsContext, now: number) {
  const today = dateOf(now);
  const day = weekday(now);
  const rows = await context.db.execute<
    Names & {
      id: string;
      userId: string;
      stopId: string;
      minutesBefore: number;
      label: string | null;
      snoozedUntil: number | null;
      scheduledTripId: string;
      departTime: string;
      typicalDelayS: number | null;
      delaySamples: number;
      metres: number;
    }
  >(sql`
    select
      a.id,
      a.user_id as "userId",
      a.stop_id as "stopId",
      a.minutes_before as "minutesBefore",
      a.label,
      extract(epoch from a.snoozed_until)::float8 * 1000 as "snoozedUntil",
      st.id as "scheduledTripId",
      st.depart_time::text as "departTime",
      st.typical_delay_s as "typicalDelayS",
      st.delay_samples as "delaySamples",
      abs(
        rs.distance_along_m
        - case st.direction when 'outbound' then ends.first else ends.last end
      )::float8 as "metres",
      r.name_en as "routeEn",
      r.name_hi as "routeHi",
      s.name_en as "stopEn",
      s.name_hi as "stopHi"
    from stop_alerts a
    join scheduled_trips st on st.id = a.scheduled_trip_id
    join routes r on r.id = st.route_id and r.active
    join route_stops rs on rs.route_id = r.id and rs.stop_id = a.stop_id
    join stops s on s.id = a.stop_id
    cross join lateral (
      select min(distance_along_m) as first, max(distance_along_m) as last
      from route_stops where route_id = r.id
    ) as ends
    where a.enabled
      and ${day}::smallint = any(a.days_of_week)
      and ${day}::smallint = any(st.days_of_week)
      and not exists (
        select 1 from trips t
        where t.scheduled_trip_id = st.id
          and t.service_date = ${today}::date
          and (
            t.status in ('live', 'cancelled')
            or (t.status = 'completed' and t.end_reason is distinct from 'silence')
          )
      )`);

  const tells: Tell[] = [];
  for (const alert of rows) {
    const usual = usualDelayS(alert) ?? 0;
    const time = timetableAt(startOfDay(now), alert.departTime, alert.metres) + usual * 1000;
    const buzzAt = time - alert.minutesBefore * MINUTE;
    if (now < buzzAt || now >= Math.min(time, buzzAt + CATCH_UP_MS)) continue;
    if (isSnoozed(alert.snoozedUntil, now)) continue;
    const run = runOf(alert.scheduledTripId, today);
    if (!(await claim(context.redis, alertFiredKey(alert.id, run)))) continue;
    const n = Math.max(1, Math.ceil((time - now) / MINUTE));
    tells.push({
      userId: alert.userId,
      channelId: 'arrivals',
      data: { kind: 'weekly', alertId: alert.id, stopId: alert.stopId },
      text: (lang) => {
        const name = alert.label ?? (lang === 'hi' ? alert.routeHi : alert.routeEn);
        return {
          title: textsIn(lang).weekly(name, n),
          body: textsIn(lang).weeklyDetail(placeOf(alert, lang, time)),
        };
      },
    });
  }
  await deliver(context, tells);
}

/** To every phone of each rider. Phones that dropped the app are forgotten. */
export async function deliver({ db, send }: AlertsContext, tells: Tell[]) {
  if (tells.length === 0) return;
  const users = [...new Set(tells.map(({ userId }) => userId))];
  const phones = await db.select().from(devices).where(inArray(devices.userId, users));
  const pushes = tells.flatMap(({ userId, data, channelId, text }) =>
    phones
      .filter((phone) => phone.userId === userId)
      .map((phone): Push => ({ to: phone.pushToken, ...text(phone.lang), data, channelId })),
  );
  if (pushes.length === 0) return;
  const gone = await send(pushes);
  if (gone.length > 0) await db.delete(devices).where(inArray(devices.pushToken, gone));
}
