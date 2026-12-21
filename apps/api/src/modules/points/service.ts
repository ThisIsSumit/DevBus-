import { schema } from '@devbus/db';
import { POINTS_STREAM, type LocationBatch, type StreamPoint } from '@devbus/shared';
import { and, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';

import { HttpError } from '../../errors';

const { tripRiders, trips } = schema;

const DAY_S = 24 * 60 * 60;
/** The phone's clock and ours may differ a little. */
const CLOCK_MS = 2 * 60_000;

/**
 * Checks the rider is on the trip, then adds each point to the stream for the location worker. The
 * trip need not be live yet: its first point makes it so. Points that arrive late, after a stretch
 * without signal, still count if they are from before the end.
 */
export async function addPoints(
  { db, redis }: FastifyInstance,
  userId: string,
  tripId: string,
  { points }: LocationBatch,
) {
  const rides = await db
    .select({
      leftAt: tripRiders.leftAt,
      status: trips.status,
      endedAt: trips.endedAt,
      endReason: trips.endReason,
    })
    .from(tripRiders)
    .innerJoin(trips, eq(trips.id, tripRiders.tripId))
    .where(and(eq(tripRiders.userId, userId), eq(tripRiders.tripId, tripId)));
  const [trip] = rides;
  if (!trip) throw new HttpError('forbidden', 'You are not on this trip');
  if (trip.status === 'cancelled') throw new HttpError('not_found', 'This trip was cancelled');

  const now = Date.now();
  const left = rides.some(({ leftAt }) => !leftAt)
    ? now
    : Math.max(...rides.map(({ leftAt }) => leftAt?.getTime() ?? 0));
  // After silence the bus may still be driving, so that is not an end.
  const over = trip.status === 'completed' && trip.endReason !== 'silence';
  const until = over ? Math.min(left, trip.endedAt?.getTime() ?? left) : left;
  const inTime = new Map(
    points
      .map((point) => [Date.parse(point.recordedAt), point] as const)
      .filter(([at]) => at > now - DAY_S * 1000 && at <= until + CLOCK_MS),
  );
  if (inTime.size === 0) return;

  // A phone sends a batch again when the answer got lost.
  const seenKey = `seen:${userId}`;
  const times = [...inTime.keys()];
  const seen = await redis.smismember(seenKey, ...times);
  const fresh = times.filter((_, index) => !seen[index]);
  if (fresh.length === 0) return;

  const adding = redis.multi();
  for (const at of fresh) {
    const point: StreamPoint = { ...inTime.get(at)!, tripId, userId };
    // Nobody needs a live position of yesterday: what no worker has read by then is dropped.
    const oldest = now - DAY_S * 1000;
    adding.xadd(POINTS_STREAM, 'MINID', '~', oldest, '*', 'point', JSON.stringify(point));
  }
  adding.sadd(seenKey, ...fresh).expire(seenKey, DAY_S);
  for (const [error] of (await adding.exec()) ?? []) if (error) throw error;
}
