import type { OffBusFlag } from '@devbus/shared';
import { sql } from 'drizzle-orm';

import { deliver, type AlertsContext } from './check';
import { textsIn } from './texts';

/** Asks a flagged rider "Are you on this bus?", on each of their phones. */
export async function askOnBus(context: AlertsContext, { tripId, userId }: OffBusFlag) {
  const [route] = await context.db.execute<{ routeEn: string; routeHi: string }>(sql`
    select r.name_en as "routeEn", r.name_hi as "routeHi"
    from trips t
    join scheduled_trips s on s.id = t.scheduled_trip_id
    join routes r on r.id = s.route_id
    where t.id = ${tripId}`);
  if (!route) return;
  await deliver(context, [
    {
      userId,
      data: { kind: 'onBus', tripId },
      channelId: 'sharing',
      text: (lang) => ({
        title: textsIn(lang).onBus,
        body: textsIn(lang).onBusDetail(lang === 'hi' ? route.routeHi : route.routeEn),
      }),
    },
  ]);
}
