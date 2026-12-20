import { z } from 'zod';

import { reportType } from './enums';
import { fullness } from './events';

/** Body of POST /reports. */
export const reportBody = z.object({
  tripId: z.string().min(1),
  type: reportType,
  /** Asked only for a crowded bus. */
  fullness: fullness.nullable(),
});
export type ReportBody = z.infer<typeof reportBody>;
