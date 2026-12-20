import { z } from 'zod';

export const alertParams = z.object({ id: z.uuid() });

const alert = { stopId: z.uuid(), minutesBefore: z.number().int().min(1).max(60) };

/** For a bus that is running, or for a departure in the timetable. */
export const alertBody = z.union([
  z.strictObject({ ...alert, tripId: z.uuid() }),
  z.strictObject({ ...alert, scheduledTripId: z.uuid() }),
]);
export type AlertBody = z.infer<typeof alertBody>;
