import { z } from 'zod';

import { reportType } from './enums';
import { fullness } from './events';

/** Body of POST /reports. */
export const reportBody = z
  .object({
    tripId: z.uuid(),
    type: reportType,
    /** How full a crowded bus is. Left out of the other reports. */
    fullness: fullness.nullable(),
  })
  .refine(({ type, fullness }) => type !== 'crowded' || fullness !== null, {
    path: ['fullness'],
    message: 'A crowded bus needs how full it is',
  });
export type ReportBody = z.infer<typeof reportBody>;

/** Answer of POST /reports. */
export const reportResult = z.object({
  /** Other people with an alert for this bus at a stop it has not reached yet. */
  waitingAhead: z.number().int().nonnegative(),
  /** The trip is cancelled now: enough trusted riders have said so. */
  cancelled: z.boolean(),
});
export type ReportResult = z.infer<typeof reportResult>;

/** Trusted riders who must say a bus is cancelled before it is taken off the map. */
export const CANCELLED_BY = 2;
