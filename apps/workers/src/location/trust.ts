import { schema, type Db } from '@devbus/db';
import { TRUST_AGREED, TRUST_MOCKED, TRUST_OFF_BUS, type RiderFlagReason } from '@devbus/shared';
import { and, eq, inArray, sql } from 'drizzle-orm';

const { riderFlags, tripRiders, users } = schema;

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

export type Flag = { tripId: string; userId: string; reason: RiderFlagReason };

const CHANGE: Record<RiderFlagReason, number> = {
  mock_location: TRUST_MOCKED,
  off_bus: TRUST_OFF_BUS,
};

/**
 * Saves flags and lowers the trust of each flagged rider. A flag that was saved before, as when a
 * batch is done again, changes nothing. Returns the flags that are new.
 */
export async function flagRiders(tx: Tx, flags: Flag[]): Promise<Flag[]> {
  if (flags.length === 0) return [];
  const added = await tx
    .insert(riderFlags)
    .values(flags)
    .onConflictDoNothing()
    .returning({ tripId: riderFlags.tripId, userId: riderFlags.userId, reason: riderFlags.reason });
  for (const { tripId, userId, reason } of added) {
    await changeTrust(tx, [userId], CHANGE[reason]);
    // The rest of this trip counts for nothing: matchPoints reads the trust of the ride.
    if (reason === 'mock_location') {
      await tx
        .update(tripRiders)
        .set({ trustScore: 0 })
        .where(and(eq(tripRiders.tripId, tripId), eq(tripRiders.userId, userId)));
    }
  }
  return added;
}

/** Riders who agreed with the others all the way to the last stop. */
export const rewardRiders = (tx: Tx, userIds: string[]) => changeTrust(tx, userIds, TRUST_AGREED);

async function changeTrust(tx: Tx, userIds: string[], by: number) {
  if (userIds.length === 0) return;
  await tx
    .update(users)
    .set({ trustScore: sql`least(1, greatest(0, ${users.trustScore} + ${by}))` })
    .where(inArray(users.id, userIds));
}
