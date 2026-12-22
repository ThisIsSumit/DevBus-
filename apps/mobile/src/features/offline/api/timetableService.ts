import { timetable, type TimetableDeparture } from '@devbus/shared';

import { api } from '../../../lib/api';

/** GET /timetable: every departure, for the phone to keep. */
export async function getTimetable(): Promise<TimetableDeparture[]> {
  const { departures } = await api('/v1/timetable', timetable);
  return departures;
}
