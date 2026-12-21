import { schema, type Db } from '@devbus/db';
import { hourOfWeek, usualDelayS, type EtaConfidence } from '@devbus/shared';
import { sql } from 'drizzle-orm';

import type { Trip } from '../location/match';

import { timetableOf, type Pass } from './live';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** ETAs are kept for scoring once a minute: enough to see how they improve as the bus comes. */
export const SAMPLE_EVERY_MS = 60_000;

export type Sample = {
  madeAt: number;
  confidence: Exclude<EtaConfidence, 'scheduled'>;
  /** Stop id and predicted time, as predict() gives them. */
  times: [stopId: string, time: number][];
};

export type Recorded = { trip: Trip; passes: Pass[]; sample?: Sample };

const { etaAccuracy, etaPredictions, stopPasses } = schema;

/**
 * Saves the stops each bus went by, scores every ETA that was kept for them, and keeps the new
 * ones. Done again with the same batch, it changes nothing: a pass saved before is not scored twice.
 */
export async function record(tx: Tx, recorded: Recorded[]) {
  const passes = recorded.flatMap(({ trip, passes: list }) =>
    list.map((pass) => ({ trip, ...pass })),
  );
  if (passes.length > 0) {
    const fresh = await tx
      .insert(stopPasses)
      .values(
        passes.map(({ trip, stopId, passedAt, timetableAt }) => ({
          tripId: trip.id,
          stopId,
          scheduledTripId: trip.scheduledTripId,
          routeId: trip.routeId,
          passedAt: new Date(passedAt),
          timetableAt: new Date(timetableAt),
        })),
      )
      .onConflictDoNothing()
      .returning({ tripId: stopPasses.tripId, stopId: stopPasses.stopId });
    const scored = passes.filter(({ trip, stopId }) =>
      fresh.some((row) => row.tripId === trip.id && row.stopId === stopId),
    );
    if (scored.length > 0) await score(tx, scored);
  }

  const samples = recorded.flatMap(({ trip, sample }) =>
    sample
      ? sample.times.map(([stopId, time]) => ({
          tripId: trip.id,
          stopId,
          madeAt: new Date(sample.madeAt),
          predictedAt: new Date(time),
          confidence: sample.confidence,
        }))
      : [],
  );
  if (samples.length > 0) await tx.insert(etaPredictions).values(samples).onConflictDoNothing();
}

async function score(tx: Tx, passes: (Pass & { trip: Trip })[]) {
  const list = JSON.stringify(
    passes.map(({ trip, stopId, passedAt }) => ({
      trip_id: trip.id,
      route_id: trip.routeId,
      stop_id: stopId,
      passed_at: new Date(passedAt).toISOString(),
    })),
  );
  const local = (column: ReturnType<typeof sql>) => sql`(${column} at time zone 'Asia/Kolkata')`;
  await tx.execute(sql`
    insert into eta_accuracy (route_id, stop_id, confidence, made_at, horizon_s, error_s, hour_of_week)
    select
      p.route_id,
      p.stop_id,
      e.confidence,
      e.made_at,
      round(extract(epoch from p.passed_at - e.made_at)),
      round(extract(epoch from p.passed_at - e.predicted_at)),
      ((extract(isodow from ${local(sql`e.made_at`)}) - 1) * 24
        + extract(hour from ${local(sql`e.made_at`)}))::smallint
    from jsonb_to_recordset(${list}::jsonb)
      as p(trip_id uuid, route_id uuid, stop_id uuid, passed_at timestamptz)
    join eta_predictions e
      on e.trip_id = p.trip_id and e.stop_id = p.stop_id and e.made_at <= p.passed_at`);
  await tx.execute(sql`
    delete from eta_predictions e
    using jsonb_to_recordset(${list}::jsonb) as p(trip_id uuid, stop_id uuid)
    where e.trip_id = p.trip_id and e.stop_id = p.stop_id`);

  // What the app showed while nobody shared the bus: the timetable with the usual delay.
  await tx.insert(etaAccuracy).values(
    passes.map(({ trip, stopId, passedAt, timetableAt }) => {
      const madeAt = timetableOf(trip)(trip.firstStopM);
      const expected = timetableAt + (usualDelayS(trip) ?? 0) * 1000;
      return {
        routeId: trip.routeId,
        stopId,
        confidence: 'scheduled' as const,
        madeAt: new Date(madeAt),
        horizonS: Math.round((passedAt - madeAt) / 1000),
        errorS: Math.round((passedAt - expected) / 1000),
        hourOfWeek: hourOfWeek(madeAt),
      };
    }),
  );
}
