import type { Direction, ScheduledTrip } from '@devbus/shared';

import { UNA_ROUTE_ID } from './ids';

const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];
const NOT_SUNDAY = [1, 2, 3, 4, 5, 6];

/** For the tests. Made-up times, apart from the ones shown in the designs. */
export const scheduledTrips: ScheduledTrip[] = [
  ...departures(
    UNA_ROUTE_ID,
    'outbound',
    '05:40 06:35 07:30 08:30 10:05 11:40 13:20 15:10 16:45 18:30',
  ),
  ...departures(
    UNA_ROUTE_ID,
    'inbound',
    '05:50 07:00 08:55 09:05 10:10 10:25 10:40 12:30 14:15 16:00 17:40 19:10',
  ),
  ...departures('chandigarh', 'outbound', '04:45 06:15 08:00 09:50 12:15 14:30 17:45 21:00'),
  ...departures('chandigarh', 'inbound', '05:15 07:10 09:20 11:45 14:00 16:20 19:30 22:15'),
  ...departures('dharamshala', 'outbound', '06:00 07:45 09:30 11:15 13:40 15:50 17:30'),
  ...departures('dharamshala', 'inbound', '05:30 07:20 08:10 10:30 12:50 15:00 17:10'),
  ...departures('shimla', 'outbound', '06:30 09:00 11:00 13:30 16:30 20:15'),
  ...departures('shimla', 'inbound', '05:45 08:15 10:30 13:00 16:00 19:45'),
  ...departures('mandi', 'outbound', '06:20 08:15 10:20 13:00 16:10', NOT_SUNDAY),
  ...departures('mandi', 'inbound', '06:45 09:10 11:50 14:40 17:20', NOT_SUNDAY),
];

/** Ids read like "una-outbound-0830". */
function departures(
  routeId: string,
  direction: Direction,
  times: string,
  daysOfWeek = EVERY_DAY,
): ScheduledTrip[] {
  return times.split(' ').map((departTime) => ({
    id: `${routeId}-${direction}-${departTime.replace(':', '')}`,
    routeId,
    direction,
    departTime,
    daysOfWeek,
    operatorNote: null,
  }));
}
