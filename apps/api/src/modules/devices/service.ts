import { schema, type Db } from '@devbus/db';
import type { DeviceBody } from '@devbus/shared';
import { and, eq, ne } from 'drizzle-orm';

const { devices } = schema;

/**
 * Where this phone's push notifications go. A phone belongs to whoever signed in on it last, so the
 * same token leaves any other account.
 */
export async function registerDevice(
  db: Db,
  userId: string,
  { pushToken, platform, lang }: DeviceBody,
) {
  await db.transaction(async (tx) => {
    await tx
      .delete(devices)
      .where(and(eq(devices.pushToken, pushToken), ne(devices.userId, userId)));
    await tx
      .insert(devices)
      .values({ userId, pushToken, platform, lang })
      .onConflictDoUpdate({
        target: [devices.userId, devices.pushToken],
        set: { platform, lang, updatedAt: new Date() },
      });
  });
}
